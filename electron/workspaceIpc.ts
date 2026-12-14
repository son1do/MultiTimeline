import { app, dialog, ipcMain } from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AccountProfile, ThemeMode, WorkspaceState } from '../shared/types';
import { getAccountService } from '../shared/types';

export interface WorkspaceIpcContext {
  getWorkspacePath: () => string;
  getCachedAccounts: () => AccountProfile[];
  setCachedAccounts: (accounts: AccountProfile[]) => void;
  setMinimizeToTray: (enabled: boolean) => void;
  refreshTrayMenu: () => void;
  onNewXAccount: (themeMode: ThemeMode | undefined) => void;
}

export function registerWorkspaceIpc(ctx: WorkspaceIpcContext): void {
  let workspaceSaveQueue: Promise<void> = Promise.resolve();
  let workspaceSaveSeq = 0;

  ipcMain.handle('workspace:load', async (): Promise<WorkspaceState | null> => {
    try {
      const raw = await fs.readFile(ctx.getWorkspacePath(), 'utf-8');
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.columns)
      ) {
        ctx.setMinimizeToTray(Boolean(parsed.minimizeToTray));
        ctx.setCachedAccounts(parsed.accounts);
        ctx.refreshTrayMenu();
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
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
    const targetPath = ctx.getWorkspacePath();
    const payload = JSON.stringify(state, null, 2);

    const runSave = async () => {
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
      const currentPath = ctx.getWorkspacePath();
      const backupPath = path.join(app.getPath('userData'), 'workspace.backup.json');
      try {
        await fs.copyFile(currentPath, backupPath);
      } catch {
        // Ignore if current workspace file does not exist yet
      }
      ctx.setMinimizeToTray(Boolean(parsed.minimizeToTray));
      ctx.setCachedAccounts(parsed.accounts);
      ctx.refreshTrayMenu();
      return parsed;
    }
    throw new Error('無効なワークスペースJSON形式です');
  });
}
