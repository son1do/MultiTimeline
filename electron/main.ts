import { app, BrowserWindow, ipcMain, Notification, session, shell } from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DesktopNotificationPayload, WorkspaceState } from '../shared/types';

const WORKSPACE_FILE_NAME = 'workspace.json';
const APP_USER_MODEL_ID = 'com.multitimeline.app';

let primaryWindow: BrowserWindow | null = null;

const ALLOWED_POPUP_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
  'api.x.com',
  'api.twitter.com',
  'accounts.google.com',
  'appleid.apple.com',
]);

function getWorkspacePath(): string {
  return path.join(app.getPath('userData'), WORKSPACE_FILE_NAME);
}

function getCleanChromeUserAgent(rawUa: string): string {
  return rawUa
    .replace(/\sElectron\/[\d.]+/g, '')
    .replace(/\smulti-timeline\/[\d.]+/gi, '');
}

function isAllowedPopupUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (ALLOWED_POPUP_HOSTS.has(parsed.hostname)) {
      return true;
    }
    return parsed.hostname.endsWith('.x.com') || parsed.hostname.endsWith('.twitter.com');
  } catch {
    return false;
  }
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function createMainWindow(): Promise<BrowserWindow> {
  const mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 780,
    minHeight: 540,
    backgroundColor: '#0D0E10',
    autoHideMenuBar: true,
    title: 'MultiTimeline',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const isDevArg = process.argv.includes('--dev');
  const devUrl =
    process.env.VITE_DEV_SERVER_URL ??
    (!app.isPackaged && isDevArg ? 'http://localhost:5173' : undefined);
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    await mainWindow.loadFile(indexPath);
  }

  primaryWindow = mainWindow;
  mainWindow.on('closed', () => {
    if (primaryWindow === mainWindow) {
      primaryWindow = null;
    }
  });

  return mainWindow;
}

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() !== 'webview') {
    return;
  }

  const cleanUa = getCleanChromeUserAgent(contents.getUserAgent());
  contents.setUserAgent(cleanUa);

  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 560,
          height: 700,
          autoHideMenuBar: true,
          backgroundColor: '#0D0E10',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }

    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
});

ipcMain.handle('workspace:load', async (): Promise<WorkspaceState | null> => {
  try {
    const raw = await fs.readFile(getWorkspacePath(), 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.accounts) && Array.isArray(parsed.columns)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
});

ipcMain.handle('workspace:save', async (_event, state: WorkspaceState): Promise<void> => {
  const targetPath = getWorkspacePath();
  const tempPath = `${targetPath}.tmp`;
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(tempPath, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tempPath, targetPath);
});

ipcMain.handle('session:clear', async (_event, partition: string): Promise<void> => {
  if (!partition.startsWith('persist:account-')) {
    throw new Error('Invalid partition identifier');
  }
  const targetSession = session.fromPartition(partition);
  await targetSession.clearStorageData();
  await targetSession.clearCache();
});

ipcMain.handle('shell:openExternal', async (_event, url: string): Promise<void> => {
  if (isSafeExternalUrl(url)) {
    await shell.openExternal(url);
  }
});

ipcMain.handle(
  'notification:show',
  async (_event, payload: DesktopNotificationPayload): Promise<void> => {
    if (!Notification.isSupported()) {
      return;
    }
    const title = typeof payload?.title === 'string' ? payload.title.slice(0, 120) : '';
    const body = typeof payload?.body === 'string' ? payload.body.slice(0, 240) : '';
    if (!title || !body) {
      return;
    }
    const notification = new Notification({ title, body });
    notification.on('click', () => {
      if (primaryWindow && !primaryWindow.isDestroyed()) {
        if (primaryWindow.isMinimized()) {
          primaryWindow.restore();
        }
        primaryWindow.show();
        primaryWindow.focus();
      }
    });
    notification.show();
  }
);

app.setAppUserModelId(APP_USER_MODEL_ID);

app.whenReady().then(() => {
  void createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
