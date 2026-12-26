import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  session,
  shell,
  Tray,
  webContents,
} from 'electron';
import * as path from 'node:path';
import type {
  AccountProfile,
  AppMemoryMetrics,
  AppShortcutAction,
  DesktopNotificationPayload,
  ResolvedTheme,
  ServiceKind,
  ThemeMode,
  WebViewMemoryEntry,
} from '../shared/types';
import {
  getAccountService,
  normalizeInstanceOrigin,
} from '../shared/types';
import {
  loadWindowState,
  saveWindowStateSync,
  type WindowState,
} from './windowState';
import {
  getTitleBarOverlayOptions,
  getWindowBackgroundColor,
  loadInitialThemeSync,
  syncNativeThemeAndXCookies,
} from './themeSync';
import { checkForAppUpdate, downloadAndLaunchUpdate } from './updateChecker';
import {
  copyImageUrlToClipboard,
  popupWebviewContextMenu,
  saveImageUrlWithDialog,
} from './webviewContextMenu';
import {
  openAccountLoginWindow,
  openQuickPostWindow,
  type AccountLoginWindowParams,
  type QuickPostWindowParams,
} from './composeWindow';
import { registerWorkspaceIpc } from './workspaceIpc';
import { fetchRssFeedFromUrl } from './rssFetcher';
import {
  resolveFeedbackEndpoint,
  submitFeedbackToWorker,
} from './feedbackClient';

const WORKSPACE_FILE_NAME = 'workspace.json';
const APP_USER_MODEL_ID = 'com.multitimeline.app';

let primaryWindow: BrowserWindow | null = null;
let appTray: Tray | null = null;
let minimizeToTrayEnabled = false;
let alwaysOnTopEnabled = false;
let trayDndActive = false;
let isAppQuitting = false;
let cachedAccounts: AccountProfile[] = [];
let cachedPresets: Array<{ id: string; name: string }> = [];
let cachedActivePresetId: string | null = null;

function matchAppShortcut(input: Electron.Input): AppShortcutAction | null {
  if (input.type !== 'keyDown') {
    return null;
  }
  const key = input.key.toLowerCase();
  if (input.alt && (input.control || input.meta) && !input.shift && /^[1-9]$/.test(key)) {
    return { type: 'switch-preset', index: Number.parseInt(key, 10) - 1 };
  }
  if (input.alt && !(input.control || input.meta) && !input.shift) {
    if (key === 'arrowleft') {
      return { type: 'history-back' };
    }
    if (key === 'arrowright') {
      return { type: 'history-forward' };
    }
    return null;
  }
  if (!(input.control || input.meta) || input.alt) {
    return null;
  }
  if (input.shift && key === 'arrowleft') {
    return { type: 'move-column', direction: -1 };
  }
  if (input.shift && key === 'arrowright') {
    return { type: 'move-column', direction: 1 };
  }
  if (!input.shift && key === 'r') {
    return { type: 'reload-all' };
  }
  if (!input.shift && key === 'n') {
    return { type: 'add-column' };
  }
  if (input.shift && key === 'n') {
    return { type: 'toggle-notification-history' };
  }
  if (input.shift && key === 'b') {
    return { type: 'toggle-read-later' };
  }
  if (input.shift && key === 't') {
    return { type: 'scroll-all-top' };
  }
  if (input.shift && key === 'l') {
    return { type: 'toggle-active-readonly' };
  }
  if (input.shift && key === 'p') {
    return { type: 'open-quick-post' };
  }
  if (!input.shift && key === 'k') {
    return { type: 'open-cross-search' };
  }
  if (!input.shift && key === 'f') {
    return { type: 'find-in-column' };
  }
  if ((!input.shift && key === '/') || key === '?') {
    return { type: 'open-shortcuts-help' };
  }
  if (!input.shift && /^[1-9]$/.test(key)) {
    return { type: 'focus-column', index: Number.parseInt(key, 10) - 1 };
  }
  return null;
}

function resolveBuildAssetPath(fileName: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'assets', fileName);
  }
  return path.join(__dirname, '..', '..', 'build', fileName);
}

function focusPrimaryWindow(): void {
  if (primaryWindow && !primaryWindow.isDestroyed()) {
    if (primaryWindow.isMinimized()) {
      primaryWindow.restore();
    }
    primaryWindow.show();
    primaryWindow.focus();
  }
}

function refreshTrayMenu(): void {
  if (!appTray) {
    return;
  }
  appTray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'MultiTimeline を表示',
        click: () => focusPrimaryWindow(),
      },
      {
        label: 'クイックポストを開く',
        click: () => {
          focusPrimaryWindow();
          if (primaryWindow && !primaryWindow.isDestroyed()) {
            primaryWindow.webContents.send('tray:action', 'open-quick-post');
          }
        },
      },
      {
        label: 'すべて再読み込み',
        click: () => {
          if (primaryWindow && !primaryWindow.isDestroyed()) {
            primaryWindow.webContents.send('tray:action', 'reload-all');
          }
        },
      },
      ...(cachedPresets.length > 1
        ? [
            {
              label: 'プリセット切替',
              submenu: cachedPresets.map((preset) => ({
                label: preset.name,
                type: 'radio' as const,
                checked: preset.id === cachedActivePresetId,
                click: () => {
                  focusPrimaryWindow();
                  if (primaryWindow && !primaryWindow.isDestroyed()) {
                    primaryWindow.webContents.send('tray:action', {
                      type: 'switch-preset',
                      presetId: preset.id,
                    });
                  }
                },
              })),
            },
          ]
        : []),
      { type: 'separator' },
      {
        label: 'おやすみモード（通知一時停止）',
        type: 'checkbox',
        checked: trayDndActive,
        click: () => {
          if (primaryWindow && !primaryWindow.isDestroyed()) {
            primaryWindow.webContents.send('tray:action', 'toggle-dnd');
          }
        },
      },
      {
        label: '常に最前面に表示',
        type: 'checkbox',
        checked: alwaysOnTopEnabled,
        click: (menuItem) => {
          alwaysOnTopEnabled = Boolean(menuItem.checked);
          if (primaryWindow && !primaryWindow.isDestroyed()) {
            primaryWindow.setAlwaysOnTop(alwaysOnTopEnabled);
            primaryWindow.webContents.send(
              'window:alwaysOnTopChanged',
              alwaysOnTopEnabled
            );
          }
        },
      },
      {
        label: '閉じるボタンでトレイに常駐',
        type: 'checkbox',
        checked: minimizeToTrayEnabled,
        click: (menuItem) => {
          minimizeToTrayEnabled = menuItem.checked;
          if (primaryWindow && !primaryWindow.isDestroyed()) {
            primaryWindow.webContents.send(
              'tray:minimizeToTrayChanged',
              minimizeToTrayEnabled
            );
          }
        },
      },
      { type: 'separator' },
      {
        label: '終了',
        click: () => {
          isAppQuitting = true;
          app.quit();
        },
      },
    ])
  );
}

function setupTray(): void {
  if (appTray) {
    return;
  }
  const trayIconPath = resolveBuildAssetPath('tray-icon.png');
  const trayIcon = nativeImage.createFromPath(trayIconPath);
  if (trayIcon.isEmpty()) {
    return;
  }

  appTray = new Tray(trayIcon.resize({ width: 16, height: 16 }));
  appTray.setToolTip('MultiTimeline');
  appTray.on('click', () => {
    focusPrimaryWindow();
  });
  refreshTrayMenu();
}

const ALLOWED_POPUP_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
  'api.x.com',
  'api.twitter.com',
  'bsky.app',
  'www.bsky.app',
  'bsky.social',
  'threads.net',
  'www.threads.net',
  'threads.com',
  'www.threads.com',
  'instagram.com',
  'www.instagram.com',
  'facebook.com',
  'www.facebook.com',
  'mastodon.social',
  'misskey.io',
  'reddit.com',
  'www.reddit.com',
  'old.reddit.com',
  'chat.reddit.com',
  'tumblr.com',
  'www.tumblr.com',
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

const EXTERNAL_REDIRECTOR_HOSTS = new Set([
  't.co',
  'l.instagram.com',
  'l.threads.net',
  'l.threads.com',
  'l.facebook.com',
  'lm.facebook.com',
  'out.reddit.com',
  't.umblr.com',
]);

function isAllowedPopupUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (EXTERNAL_REDIRECTOR_HOSTS.has(hostname)) {
      return false;
    }
    if (ALLOWED_POPUP_HOSTS.has(hostname)) {
      return true;
    }
    for (const account of cachedAccounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname.toLowerCase();
        if (hostname === originHost) {
          return true;
        }
      }
    }
    return (
      hostname.endsWith('.x.com') ||
      hostname.endsWith('.twitter.com') ||
      hostname.endsWith('.bsky.app') ||
      hostname.endsWith('.bsky.social') ||
      hostname.endsWith('.threads.net') ||
      hostname.endsWith('.threads.com') ||
      hostname.endsWith('.instagram.com') ||
      hostname.endsWith('.reddit.com') ||
      hostname.endsWith('.tumblr.com')
    );
  } catch {
    return false;
  }
}

const IN_APP_NAVIGATION_DOMAIN_SUFFIXES = [
  'x.com',
  'twitter.com',
  'bsky.app',
  'bsky.social',
  'threads.net',
  'threads.com',
  'instagram.com',
  'facebook.com',
  'meta.com',
  'mastodon.social',
  'misskey.io',
  'reddit.com',
  'redd.it',
  'tumblr.com',
  'txmblr.com',
  'accounts.google.com',
  'appleid.apple.com',
  'challenges.cloudflare.com',
  'arkoselabs.com',
  'funcaptcha.com',
  'hcaptcha.com',
  'recaptcha.net',
  'gstatic.com',
];

function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function shouldOpenNavigationExternally(
  currentUrl: string,
  targetUrl: string
): boolean {
  if (!isSafeExternalUrl(targetUrl)) {
    return false;
  }
  try {
    const target = new URL(targetUrl);
    const targetHost = target.hostname.toLowerCase();

    if (EXTERNAL_REDIRECTOR_HOSTS.has(targetHost)) {
      return true;
    }

    if (currentUrl) {
      try {
        const currentHost = new URL(currentUrl).hostname.toLowerCase();
        if (
          currentHost === targetHost ||
          hostMatchesDomain(targetHost, currentHost.replace(/^www\./, '')) ||
          hostMatchesDomain(currentHost, targetHost.replace(/^www\./, ''))
        ) {
          return false;
        }
      } catch {
        // Ignore invalid current URL
      }
    }

    if (
      IN_APP_NAVIGATION_DOMAIN_SUFFIXES.some((domain) =>
        hostMatchesDomain(targetHost, domain)
      )
    ) {
      return false;
    }

    for (const account of cachedAccounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname.toLowerCase();
        if (hostMatchesDomain(targetHost, originHost)) {
          return false;
        }
      }
    }

    return true;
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

let currentResolvedTheme: ResolvedTheme = 'dark';

async function applyThemeAndSyncCookies(
  resolvedTheme: ResolvedTheme,
  themeMode?: ThemeMode
): Promise<void> {
  currentResolvedTheme = resolvedTheme;
  await syncNativeThemeAndXCookies({
    resolvedTheme,
    themeMode,
    accounts: cachedAccounts,
    workspacePath: getWorkspacePath(),
    onFallbackAccountsLoaded: (accounts) => {
      cachedAccounts = accounts;
    },
  });
}

async function createMainWindow(): Promise<BrowserWindow> {
  const initialWindowState = loadWindowState();
  const { resolvedTheme: initialTheme } = loadInitialThemeSync(getWorkspacePath());
  currentResolvedTheme = initialTheme;
  let lastNormalBounds = {
    x: initialWindowState.x,
    y: initialWindowState.y,
    width: initialWindowState.width,
    height: initialWindowState.height,
  };
  let saveStateTimer: NodeJS.Timeout | null = null;

  const windowIconPath = resolveBuildAssetPath('icon.png');
  const windowIcon = nativeImage.createFromPath(windowIconPath);

  const mainWindow = new BrowserWindow({
    x: initialWindowState.x,
    y: initialWindowState.y,
    width: initialWindowState.width,
    height: initialWindowState.height,
    minWidth: 380,
    minHeight: 540,
    show: false,
    backgroundColor: getWindowBackgroundColor(initialTheme),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32'
      ? { titleBarOverlay: getTitleBarOverlayOptions(initialTheme) }
      : {}),
    title: 'MultiTimeline',
    icon: windowIcon.isEmpty() ? undefined : windowIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.webContents.on('did-finish-load', () => {
    void mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  });

  const captureWindowState = (): WindowState => {
    const isMaximized = mainWindow.isMaximized();
    if (!isMaximized && !mainWindow.isMinimized()) {
      const bounds = mainWindow.getBounds();
      lastNormalBounds = {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
    }
    return {
      ...lastNormalBounds,
      isMaximized,
    };
  };

  const scheduleWindowStateSave = () => {
    if (saveStateTimer) {
      clearTimeout(saveStateTimer);
    }
    saveStateTimer = setTimeout(() => {
      saveStateTimer = null;
      if (!mainWindow.isDestroyed()) {
        saveWindowStateSync(captureWindowState());
      }
    }, 300);
  };

  mainWindow.on('move', scheduleWindowStateSave);
  mainWindow.on('resize', scheduleWindowStateSave);
  mainWindow.on('maximize', scheduleWindowStateSave);
  mainWindow.on('unmaximize', scheduleWindowStateSave);
  mainWindow.on('close', (event) => {
    if (saveStateTimer) {
      clearTimeout(saveStateTimer);
      saveStateTimer = null;
    }
    saveWindowStateSync(captureWindowState());

    if (minimizeToTrayEnabled && !isAppQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  let windowShown = false;
  const revealMainWindow = () => {
    if (windowShown || mainWindow.isDestroyed()) {
      return;
    }
    windowShown = true;
    if (initialWindowState.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  };
  mainWindow.once('ready-to-show', revealMainWindow);
  const revealFallbackTimer = setTimeout(revealMainWindow, 2500);
  mainWindow.once('closed', () => {
    clearTimeout(revealFallbackTimer);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  primaryWindow = mainWindow;
  mainWindow.on('closed', () => {
    if (primaryWindow === mainWindow) {
      primaryWindow = null;
    }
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

  return mainWindow;
}

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() !== 'webview') {
    return;
  }

  const cleanUa = getCleanChromeUserAgent(contents.getUserAgent());
  contents.setUserAgent(cleanUa);
  contents.setBackgroundThrottling(false);

  contents.on('before-input-event', (event, input) => {
    const action = matchAppShortcut(input);
    if (!action) {
      return;
    }
    event.preventDefault();
    if (primaryWindow && !primaryWindow.isDestroyed()) {
      primaryWindow.webContents.send('app:shortcut', action);
    }
  });

  contents.on('zoom-changed', (_zoomEvent, zoomDirection) => {
    if (primaryWindow && !primaryWindow.isDestroyed()) {
      primaryWindow.webContents.send('webview:zoomChanged', {
        webContentsId: contents.id,
        direction: zoomDirection,
      });
    }
  });

  contents.on('context-menu', (_ctxEvent, params) => {
    popupWebviewContextMenu({
      contents,
      params,
      accounts: cachedAccounts,
      primaryWindow,
      isSafeExternalUrl,
    });
  });

  contents.on('will-navigate', (navEvent, targetUrl) => {
    if (shouldOpenNavigationExternally(contents.getURL(), targetUrl)) {
      navEvent.preventDefault();
      void shell.openExternal(targetUrl);
    }
  });

  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 560,
          height: 700,
          autoHideMenuBar: true,
          backgroundColor: getWindowBackgroundColor(currentResolvedTheme),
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

registerWorkspaceIpc({
  getWorkspacePath,
  getCachedAccounts: () => cachedAccounts,
  setCachedAccounts: (accounts) => {
    cachedAccounts = accounts;
  },
  setCachedPresets: (presets, activePresetId) => {
    cachedPresets = presets;
    cachedActivePresetId = activePresetId;
  },
  setMinimizeToTray: (enabled) => {
    minimizeToTrayEnabled = enabled;
  },
  refreshTrayMenu,
  onNewXAccount: (themeMode) => {
    void applyThemeAndSyncCookies(currentResolvedTheme, themeMode).catch(() => {});
  },
});

ipcMain.handle('session:clear', async (_event, partition: string): Promise<void> => {
  if (!partition.startsWith('persist:account-')) {
    throw new Error('Invalid partition identifier');
  }
  const targetSession = session.fromPartition(partition);
  await targetSession.clearStorageData();
  await targetSession.clearCache();
});

ipcMain.handle(
  'session:getCacheSize',
  async (_event, partition: string): Promise<number> => {
    if (!partition.startsWith('persist:account-')) {
      return 0;
    }
    try {
      const targetSession = session.fromPartition(partition);
      return await targetSession.getCacheSize();
    } catch {
      return 0;
    }
  }
);

ipcMain.handle(
  'session:clearCache',
  async (_event, partition: string): Promise<void> => {
    if (!partition.startsWith('persist:account-')) {
      throw new Error('Invalid partition identifier');
    }
    const targetSession = session.fromPartition(partition);
    await targetSession.clearCache();
  }
);

ipcMain.handle(
  'account:openLoginWindow',
  (_event, params: AccountLoginWindowParams): Promise<void> =>
    openAccountLoginWindow(params, {
      resolvedTheme: currentResolvedTheme,
      isSafeExternalUrl,
      resolveBuildAssetPath,
      getCleanChromeUserAgent,
    })
);

ipcMain.handle('shell:openExternal', async (_event, url: string): Promise<void> => {
  if (isSafeExternalUrl(url)) {
    await shell.openExternal(url);
  }
});

ipcMain.handle(
  'media:saveImage',
  async (
    _event,
    url: string,
    service: ServiceKind | null,
    sourceWebContentsId?: number | null
  ): Promise<boolean> => {
    if (!isSafeExternalUrl(url)) {
      return false;
    }
    const sourceContents =
      typeof sourceWebContentsId === 'number'
        ? webContents.fromId(sourceWebContentsId)
        : null;
    const fetcher =
      sourceContents && !sourceContents.isDestroyed()
        ? (targetUrl: string) => sourceContents.session.fetch(targetUrl)
        : (targetUrl: string) => fetch(targetUrl);
    return saveImageUrlWithDialog(url, service, fetcher);
  }
);

ipcMain.handle(
  'media:copyImage',
  async (
    _event,
    url: string,
    sourceWebContentsId?: number | null
  ): Promise<boolean> => {
    if (!isSafeExternalUrl(url)) {
      return false;
    }
    const sourceContents =
      typeof sourceWebContentsId === 'number'
        ? webContents.fromId(sourceWebContentsId)
        : null;
    const fetcher =
      sourceContents && !sourceContents.isDestroyed()
        ? (targetUrl: string) => sourceContents.session.fetch(targetUrl)
        : (targetUrl: string) => fetch(targetUrl);
    return copyImageUrlToClipboard(url, fetcher);
  }
);

ipcMain.handle(
  'rss:fetch',
  async (_event, url: string) => fetchRssFeedFromUrl(url)
);

ipcMain.handle('feedback:isConfigured', async () => Boolean(resolveFeedbackEndpoint()));

ipcMain.handle(
  'feedback:submit',
  async (_event, payload: import('../shared/types').FeedbackSubmissionPayload) =>
    submitFeedbackToWorker(payload, {
      appVersion: app.getVersion(),
      platform: process.platform,
    })
);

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
    const notification = new Notification({
      title,
      body,
      icon: resolveBuildAssetPath('icon.png'),
      silent: Boolean(payload?.silent),
    });
    notification.on('click', () => {
      focusPrimaryWindow();
      if (
        payload?.accountId &&
        primaryWindow &&
        !primaryWindow.isDestroyed()
      ) {
        primaryWindow.webContents.send('notification:clicked', {
          accountId: payload.accountId,
          kind: payload.kind,
        });
      }
    });
    notification.show();
  }
);

ipcMain.handle(
  'compose:open',
  (_event, params: QuickPostWindowParams): Promise<void> =>
    openQuickPostWindow(params, {
      primaryWindow,
      resolvedTheme: currentResolvedTheme,
      isSafeExternalUrl,
      getCleanChromeUserAgent,
      resolveBuildAssetPath,
    })
);

ipcMain.handle('tray:setMinimizeToTray', async (_event, enabled: boolean): Promise<void> => {
  minimizeToTrayEnabled = Boolean(enabled);
  refreshTrayMenu();
});

ipcMain.handle('window:setAlwaysOnTop', async (_event, enabled: boolean): Promise<boolean> => {
  alwaysOnTopEnabled = Boolean(enabled);
  if (primaryWindow && !primaryWindow.isDestroyed()) {
    primaryWindow.setAlwaysOnTop(alwaysOnTopEnabled);
  }
  refreshTrayMenu();
  return alwaysOnTopEnabled;
});

ipcMain.handle('tray:setDndState', async (_event, active: boolean): Promise<void> => {
  trayDndActive = Boolean(active);
  refreshTrayMenu();
});

ipcMain.handle(
  'tray:setUnreadBadge',
  async (_event, hasUnread: boolean, count = 0): Promise<void> => {
    if (!appTray) {
      return;
    }
    const iconName = hasUnread ? 'tray-icon-unread.png' : 'tray-icon.png';
    const nextIcon = nativeImage.createFromPath(resolveBuildAssetPath(iconName));
    if (!nextIcon.isEmpty()) {
      appTray.setImage(nextIcon.resize({ width: 16, height: 16 }));
    }
    appTray.setToolTip(
      hasUnread && count > 0
        ? `MultiTimeline (未読 ${count}件)`
        : 'MultiTimeline'
    );
  }
);


ipcMain.handle(
  'window:setThemeOverlay',
  async (
    _event,
    resolvedTheme: ResolvedTheme,
    themeMode?: ThemeMode
  ): Promise<void> => {
    await applyThemeAndSyncCookies(resolvedTheme, themeMode);
    if (
      process.platform !== 'win32' ||
      !primaryWindow ||
      primaryWindow.isDestroyed()
    ) {
      return;
    }
    primaryWindow.setTitleBarOverlay(getTitleBarOverlayOptions(resolvedTheme));
  }
);

ipcMain.handle('startup:get', async (): Promise<boolean> => {
  return Boolean(app.getLoginItemSettings().openAtLogin);
});

ipcMain.handle('startup:set', async (_event, enabled: boolean): Promise<boolean> => {
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  return Boolean(app.getLoginItemSettings().openAtLogin);
});

ipcMain.handle('app:checkUpdate', () => checkForAppUpdate());

ipcMain.handle(
  'app:downloadAndInstallUpdate',
  (_event, downloadUrl: string, assetName?: string) =>
    downloadAndLaunchUpdate(downloadUrl, assetName, (progress) => {
      if (primaryWindow && !primaryWindow.isDestroyed()) {
        primaryWindow.webContents.send('update:downloadProgress', progress);
      }
    })
);

ipcMain.handle('app:getMemoryMetrics', (): AppMemoryMetrics => {
  const metrics = app.getAppMetrics();
  const pidMemory = new Map<number, number>();
  let totalWorkingSetKB = 0;
  for (const proc of metrics) {
    const kb = Math.max(0, Math.round(proc.memory?.workingSetSize ?? 0));
    pidMemory.set(proc.pid, kb);
    totalWorkingSetKB += kb;
  }

  const webviews: WebViewMemoryEntry[] = [];
  const countedWebviewPids = new Set<number>();
  let webviewWorkingSetKB = 0;

  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed() || wc.getType() !== 'webview') {
      continue;
    }
    const pid = wc.getOSProcessId();
    const kb = pidMemory.get(pid) ?? 0;
    if (!countedWebviewPids.has(pid)) {
      countedWebviewPids.add(pid);
      webviewWorkingSetKB += kb;
    }
    webviews.push({
      webContentsId: wc.id,
      url: wc.getURL(),
      title: wc.getTitle() || wc.getURL(),
      workingSetKB: kb,
    });
  }

  webviews.sort((a, b) => b.workingSetKB - a.workingSetKB);

  return {
    totalWorkingSetKB,
    processCount: metrics.length,
    webviewWorkingSetKB,
    webviews,
    sampledAt: Date.now(),
  };
});

ipcMain.handle('app:reloadWebContents', (_event, webContentsId: number): boolean => {
  if (typeof webContentsId !== 'number' || !Number.isFinite(webContentsId)) {
    return false;
  }
  const target = webContents.fromId(webContentsId);
  if (!target || target.isDestroyed() || target.getType() !== 'webview') {
    return false;
  }
  target.reloadIgnoringCache();
  return true;
});

if (!process.env.PORTABLE_EXECUTABLE_FILE) {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    focusPrimaryWindow();
  });

  app.whenReady().then(() => {
    void createMainWindow();
    setupTray();

    powerMonitor.on('resume', () => {
      if (primaryWindow && !primaryWindow.isDestroyed()) {
        primaryWindow.webContents.send('system:resume');
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createMainWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  isAppQuitting = true;
  if (appTray) {
    appTray.destroy();
    appTray = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
