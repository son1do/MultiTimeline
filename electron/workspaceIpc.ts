import { app, dialog, ipcMain } from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  decryptWorkspacePayload,
  encryptWorkspacePayload,
} from './backupCrypto';
import type {
  AccountProfile,
  ThemeMode,
  WorkspaceBackupInfo,
  WorkspaceState,
} from '../shared/types';
import { getAccountService } from '../shared/types';

const MAX_AUTO_BACKUPS = 5;
const BACKUP_FILE_PATTERN = /^workspace-(\d+)\.json$/;

function getBackupsDir(): string {
  return path.join(app.getPath('userData'), 'workspace-backups');
}

function buildStructureSignature(state: WorkspaceState): string {
  const accounts = (state.accounts ?? []).map((a) => `${a.id}:${a.name}:${a.service ?? 'x'}`).join(',');
  const columns = (state.columns ?? []).map((c) => `${c.id}:${c.accountId}:${c.viewKind}:${c.url}`).join(',');
  const presets = (state.presets ?? [])
    .map((p) => `${p.id}:${p.name}:${(p.columns ?? []).length}`)
    .join(',');
  return `${accounts}|${columns}|${presets}`;
}

export interface WorkspaceIpcContext {
  getWorkspacePath: () => string;
  getCachedAccounts: () => AccountProfile[];
  setCachedAccounts: (accounts: AccountProfile[]) => void;
  setCachedPresets: (
    presets: Array<{ id: string; name: string }>,
    activePresetId: string | null
  ) => void;
  setMinimizeToTray: (enabled: boolean) => void;
  refreshTrayMenu: () => void;
  onNewXAccount: (themeMode: ThemeMode | undefined) => void;
}

export function registerWorkspaceIpc(ctx: WorkspaceIpcContext): void {
  let workspaceSaveQueue: Promise<void> = Promise.resolve();
  let workspaceSaveSeq = 0;
  let lastBackupSignature: string | null = null;
  let lastBackupAt = 0;
  let skipNextAutoBackup = false;

  const maybeCreateAutoBackup = async (
    currentWorkspacePath: string,
    nextState: WorkspaceState
  ) => {
    if (skipNextAutoBackup) {
      skipNextAutoBackup = false;
      lastBackupSignature = buildStructureSignature(nextState);
      return;
    }
    try {
      const prevRaw = await fs.readFile(currentWorkspacePath, 'utf-8');
      const prevParsed = JSON.parse(prevRaw) as WorkspaceState;
      if (
        !prevParsed ||
        prevParsed.version !== 1 ||
        !Array.isArray(prevParsed.accounts) ||
        !Array.isArray(prevParsed.columns)
      ) {
        return;
      }
      const prevSig = buildStructureSignature(prevParsed);
      const nextSig = buildStructureSignature(nextState);
      const now = Date.now();
      const structureChanged = prevSig !== nextSig && prevSig !== lastBackupSignature;
      const intervalElapsed = now - lastBackupAt >= 5 * 60 * 1000 && prevRaw !== JSON.stringify(nextState, null, 2);
      if (!structureChanged && !intervalElapsed) {
        return;
      }

      const dir = getBackupsDir();
      await fs.mkdir(dir, { recursive: true });
      const backupFileName = `workspace-${now}.json`;
      const backupPath = path.join(dir, backupFileName);
      const backupTmpPath = `${backupPath}.${process.pid}.tmp`;
      await fs.writeFile(backupTmpPath, prevRaw, 'utf-8');
      await fs.rename(backupTmpPath, backupPath);
      lastBackupSignature = prevSig;
      lastBackupAt = now;

      const entries = (await fs.readdir(dir))
        .filter((name) => BACKUP_FILE_PATTERN.test(name))
        .sort((a, b) => {
          const tsA = Number(a.match(BACKUP_FILE_PATTERN)?.[1] ?? 0);
          const tsB = Number(b.match(BACKUP_FILE_PATTERN)?.[1] ?? 0);
          return tsB - tsA;
        });
      const stale = entries.slice(MAX_AUTO_BACKUPS);
      await Promise.all(
        stale.map((name) => fs.unlink(path.join(dir, name)).catch(() => {}))
      );
    } catch {
      // Ignore if workspace.json does not exist yet or backup write fails
    }
  };

  const isValidWorkspaceState = (value: unknown): value is WorkspaceState => {
    const parsed = value as WorkspaceState | null;
    return Boolean(
      parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.columns)
    );
  };

  const tryLoadLatestValidBackup = async (): Promise<WorkspaceState | null> => {
    try {
      const dir = getBackupsDir();
      const entries = (await fs.readdir(dir))
        .filter((name) => BACKUP_FILE_PATTERN.test(name))
        .sort((a, b) => {
          const tsA = Number(a.match(BACKUP_FILE_PATTERN)?.[1] ?? 0);
          const tsB = Number(b.match(BACKUP_FILE_PATTERN)?.[1] ?? 0);
          return tsB - tsA;
        });
      for (const name of entries) {
        try {
          const raw = await fs.readFile(path.join(dir, name), 'utf-8');
          const parsed = JSON.parse(raw) as unknown;
          if (isValidWorkspaceState(parsed)) {
            return parsed;
          }
        } catch {
          // Try older backup
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  ipcMain.handle('workspace:load', async (): Promise<WorkspaceState | null> => {
    let loaded: WorkspaceState | null = null;
    let fileExists = true;
    try {
      const raw = await fs.readFile(ctx.getWorkspacePath(), 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      if (isValidWorkspaceState(parsed)) {
        loaded = parsed;
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        fileExists = false;
      }
    }

    if (!loaded && fileExists) {
      loaded = await tryLoadLatestValidBackup();
    }

    if (loaded) {
      ctx.setMinimizeToTray(Boolean(loaded.minimizeToTray));
      ctx.setCachedAccounts(loaded.accounts);
      ctx.setCachedPresets(
        (loaded.presets ?? []).map((p) => ({ id: p.id, name: p.name })),
        loaded.activePresetId ?? loaded.presets?.[0]?.id ?? null
      );
      ctx.refreshTrayMenu();
      skipNextAutoBackup = true;
      return loaded;
    }
    return null;
  });

  ipcMain.handle('workspace:save', async (_event, state: WorkspaceState): Promise<void> => {
    const prevXIds = new Set(
      ctx
        .getCachedAccounts()
        .filter((acc) => getAccountService(acc) === 'x')
        .map((acc) => acc.id)
    );
    if (Array.isArray(state?.accounts)) {
      ctx.setCachedAccounts(state.accounts);
      const hasNewX = state.accounts.some(
        (acc) => getAccountService(acc) === 'x' && !prevXIds.has(acc.id)
      );
      if (hasNewX) {
        ctx.onNewXAccount(state.theme);
      }
    }
    if (Array.isArray(state?.presets)) {
      ctx.setCachedPresets(
        state.presets.map((p) => ({ id: p.id, name: p.name })),
        state.activePresetId ?? state.presets[0]?.id ?? null
      );
      ctx.refreshTrayMenu();
    }
    const targetPath = ctx.getWorkspacePath();
    const payload = JSON.stringify(state, null, 2);

    const runSave = async () => {
      await maybeCreateAutoBackup(targetPath, state);
      const tempPath = `${targetPath}.${process.pid}.${++workspaceSaveSeq}.tmp`;
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(tempPath, payload, 'utf-8');
      await fs.rename(tempPath, targetPath);
    };

    workspaceSaveQueue = workspaceSaveQueue.then(runSave, runSave);
    await workspaceSaveQueue;
  });

  ipcMain.handle(
    'workspace:export',
    async (_event, state: WorkspaceState): Promise<boolean> => {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const result = await dialog.showSaveDialog({
        title: 'ワークスペース設定をエクスポート',
        defaultPath: `multitimeline-backup-${today}.json`,
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) {
        return false;
      }
      await fs.writeFile(result.filePath, JSON.stringify(state, null, 2), 'utf-8');
      return true;
    }
  );

  ipcMain.handle(
    'workspace:exportEncrypted',
    async (_event, state: WorkspaceState, password: string): Promise<boolean> => {
      const encrypted = encryptWorkspacePayload(JSON.stringify(state, null, 2), password);
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const result = await dialog.showSaveDialog({
        title: '暗号化バックアップをエクスポート',
        defaultPath: `multitimeline-backup-${today}.mtbackup.json`,
        filters: [{ name: 'Encrypted Backup', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) {
        return false;
      }
      await fs.writeFile(result.filePath, encrypted, 'utf-8');
      return true;
    }
  );

async function buildWorkspaceDiffDetail(
  currentPath: string,
  nextState: WorkspaceState
): Promise<string> {
  const summaryLine = `アカウント: ${nextState.accounts.length} 件 / カラム: ${nextState.columns.length} 件 / プリセット: ${(nextState.presets ?? []).length} 件`;
  const lines: string[] = [summaryLine];
  try {
    const rawCurrent = await fs.readFile(currentPath, 'utf-8');
    const currentState = JSON.parse(rawCurrent) as Partial<WorkspaceState>;
    const curAccNames = new Set(
      (currentState.accounts ?? []).map((a) => a.name).filter(Boolean)
    );
    const nextAccNames = new Set(
      nextState.accounts.map((a) => a.name).filter(Boolean)
    );
    const addedAcc = Array.from(nextAccNames).filter((n) => !curAccNames.has(n));
    const removedAcc = Array.from(curAccNames).filter((n) => !nextAccNames.has(n));
    if (addedAcc.length > 0) {
      lines.push(`＋追加アカウント: ${addedAcc.slice(0, 5).join(', ')}${addedAcc.length > 5 ? ' …' : ''}`);
    }
    if (removedAcc.length > 0) {
      lines.push(`－削除アカウント: ${removedAcc.slice(0, 5).join(', ')}${removedAcc.length > 5 ? ' …' : ''}`);
    }
    const presetNames = (nextState.presets ?? []).map((p) => p.name).filter(Boolean);
    if (presetNames.length > 0) {
      lines.push(`プリセット: ${presetNames.slice(0, 5).join(', ')}${presetNames.length > 5 ? ' …' : ''}`);
    }
  } catch {
    // Ignore when no previous workspace exists
  }
  lines.push('※現在の設定は自動でバックアップされます。');
  return lines.join('\n');
}

  ipcMain.handle(
    'workspace:importEncrypted',
    async (_event, password: string): Promise<WorkspaceState | null> => {
      const result = await dialog.showOpenDialog({
        title: '暗号化バックアップをインポート',
        properties: ['openFile'],
        filters: [{ name: 'Encrypted Backup', extensions: ['json'] }],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }
      const raw = await fs.readFile(result.filePaths[0], 'utf-8');
      const decryptedJson = decryptWorkspacePayload(raw, password);
      const parsed = JSON.parse(decryptedJson) as WorkspaceState;
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.columns)
      ) {
        const confirmDetail = await buildWorkspaceDiffDetail(ctx.getWorkspacePath(), parsed);
        const confirm = await dialog.showMessageBox({
          type: 'question',
          title: '暗号化バックアップのインポート確認',
          message: 'この暗号化バックアップを現在のワークスペースへ適用しますか？',
          detail: confirmDetail,
          buttons: ['インポートして適用', 'キャンセル'],
          defaultId: 0,
          cancelId: 1,
        });
        if (confirm.response !== 0) {
          return null;
        }
        const currentPath = ctx.getWorkspacePath();
        try {
          const existing = await fs.readFile(currentPath, 'utf-8');
          await fs.writeFile(
            path.join(path.dirname(currentPath), 'workspace.backup.json'),
            existing,
            'utf-8'
          );
        } catch {
          // Ignore if no previous file exists
        }
        ctx.setMinimizeToTray(Boolean(parsed.minimizeToTray));
        ctx.setCachedAccounts(parsed.accounts);
        ctx.setCachedPresets(
          (parsed.presets ?? []).map((p) => ({ id: p.id, name: p.name })),
          parsed.activePresetId ?? parsed.presets?.[0]?.id ?? null
        );
        ctx.refreshTrayMenu();
        return parsed;
      }
      throw new Error('復号されたバックアップデータが不正です');
    }
  );

  ipcMain.handle('workspace:import', async (): Promise<WorkspaceState | null> => {
    const result = await dialog.showOpenDialog({
      title: 'ワークスペース設定をインポート',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const raw = await fs.readFile(result.filePaths[0], 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.accounts) &&
      Array.isArray(parsed.columns)
    ) {
      const confirmDetail = await buildWorkspaceDiffDetail(ctx.getWorkspacePath(), parsed);
      const confirm = await dialog.showMessageBox({
        type: 'question',
        title: 'ワークスペース設定のインポート確認',
        message: 'この設定ファイルを現在のワークスペースへ適用しますか？',
        detail: confirmDetail,
        buttons: ['インポートして適用', 'キャンセル'],
        defaultId: 0,
        cancelId: 1,
      });
      if (confirm.response !== 0) {
        return null;
      }
      const currentPath = ctx.getWorkspacePath();
      const backupPath = path.join(app.getPath('userData'), 'workspace.backup.json');
      try {
        await fs.copyFile(currentPath, backupPath);
      } catch {
        // Ignore if current workspace file does not exist yet
      }
      ctx.setMinimizeToTray(Boolean(parsed.minimizeToTray));
      ctx.setCachedAccounts(parsed.accounts);
      ctx.setCachedPresets(
        (parsed.presets ?? []).map((p) => ({ id: p.id, name: p.name })),
        parsed.activePresetId ?? parsed.presets?.[0]?.id ?? null
      );
      ctx.refreshTrayMenu();
      return parsed;
    }
    throw new Error('無効なワークスペースJSON形式です');
  });

  ipcMain.handle(
    'workspace:listBackups',
    async (): Promise<WorkspaceBackupInfo[]> => {
      const dir = getBackupsDir();
      try {
        const files = (await fs.readdir(dir))
          .filter((name) => BACKUP_FILE_PATTERN.test(name))
          .sort()
          .reverse()
          .slice(0, MAX_AUTO_BACKUPS);
        const results: WorkspaceBackupInfo[] = [];
        for (const file of files) {
          try {
            const raw = await fs.readFile(path.join(dir, file), 'utf-8');
            const parsed = JSON.parse(raw) as WorkspaceState;
            if (
              parsed &&
              parsed.version === 1 &&
              Array.isArray(parsed.accounts) &&
              Array.isArray(parsed.columns)
            ) {
              const match = file.match(BACKUP_FILE_PATTERN);
              const timestamp = match ? Number.parseInt(match[1], 10) : Date.now();
              results.push({
                id: file,
                timestamp: Number.isFinite(timestamp) ? timestamp : Date.now(),
                accountCount: parsed.accounts.length,
                columnCount: parsed.columns.length,
                presetCount: Array.isArray(parsed.presets) ? parsed.presets.length : 1,
              });
            }
          } catch {
            // Skip unreadable backup entry
          }
        }
        return results;
      } catch {
        return [];
      }
    }
  );

  ipcMain.handle(
    'workspace:restoreBackup',
    async (_event, backupId: string): Promise<WorkspaceState | null> => {
      if (typeof backupId !== 'string' || !BACKUP_FILE_PATTERN.test(backupId)) {
        throw new Error('無効なバックアップ識別子です');
      }
      const targetBackupPath = path.join(getBackupsDir(), backupId);
      const raw = await fs.readFile(targetBackupPath, 'utf-8');
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.columns)
      ) {
        const confirmDetail = await buildWorkspaceDiffDetail(ctx.getWorkspacePath(), parsed);
        const confirm = await dialog.showMessageBox({
          type: 'question',
          title: '自動バックアップの復元確認',
          message: 'この自動バックアップを現在のワークスペースへ復元しますか？',
          detail: confirmDetail,
          buttons: ['復元して適用', 'キャンセル'],
          defaultId: 0,
          cancelId: 1,
        });
        if (confirm.response !== 0) {
          return null;
        }
        const currentPath = ctx.getWorkspacePath();
        const safetyBackupPath = path.join(
          app.getPath('userData'),
          'workspace.backup.json'
        );
        try {
          await fs.copyFile(currentPath, safetyBackupPath);
        } catch {
          // Ignore if current workspace file does not exist yet
        }
        ctx.setMinimizeToTray(Boolean(parsed.minimizeToTray));
        ctx.setCachedAccounts(parsed.accounts);
        ctx.setCachedPresets(
          (parsed.presets ?? []).map((p) => ({ id: p.id, name: p.name })),
          parsed.activePresetId ?? parsed.presets?.[0]?.id ?? null
        );
        ctx.refreshTrayMenu();
        skipNextAutoBackup = true;
        return parsed;
      }
      throw new Error('無効なバックアップJSON形式です');
    }
  );
}
