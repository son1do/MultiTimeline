import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  powerMonitor,
  screen,
  session,
  shell,
  Tray,
} from 'electron';
import * as fsSync from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  AccountProfile,
  AppShortcutAction,
  AppUpdateInfo,
  DesktopNotificationPayload,
  ResolvedTheme,
  ServiceKind,
  ThemeMode,
  WorkspaceState,
} from '../shared/types';
import {
  getAccountService,
  getServiceComposeUrl,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../shared/types';

const WORKSPACE_FILE_NAME = 'workspace.json';
const WINDOW_STATE_FILE_NAME = 'window-state.json';
const APP_USER_MODEL_ID = 'com.multitimeline.app';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1480,
  height: 920,
  isMaximized: false,
};

let primaryWindow: BrowserWindow | null = null;
let appTray: Tray | null = null;
let minimizeToTrayEnabled = false;
let isAppQuitting = false;
let cachedAccounts: AccountProfile[] = [];
let workspaceSaveQueue: Promise<void> = Promise.resolve();
let workspaceSaveSeq = 0;

function detectServiceFromUrl(rawUrl: string): ServiceKind | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (
      parsed.hostname === 'x.com' ||
      parsed.hostname === 'twitter.com' ||
      parsed.hostname.endsWith('.x.com') ||
      parsed.hostname.endsWith('.twitter.com')
    ) {
      return 'x';
    }
    if (parsed.hostname === 'bsky.app' || parsed.hostname.endsWith('.bsky.app')) {
      return 'bluesky';
    }
    if (
      parsed.hostname === 'threads.net' ||
      parsed.hostname === 'threads.com' ||
      parsed.hostname.endsWith('.threads.net') ||
      parsed.hostname.endsWith('.threads.com')
    ) {
      return 'threads';
    }
    for (const account of cachedAccounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname;
        if (parsed.hostname === originHost) {
          return svc;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

function upgradeToOriginalImageUrl(rawUrl: string): { url: string; ext: string } {
  try {
    const parsed = new URL(rawUrl);
    let ext = 'jpg';
    const formatParam = parsed.searchParams.get('format');
    if (formatParam && /^[a-z0-9]+$/i.test(formatParam)) {
      ext = formatParam.toLowerCase();
    } else {
      const extMatch = parsed.pathname.match(/\.([a-z0-9]+)$/i);
      if (extMatch) {
        ext = extMatch[1].toLowerCase();
      } else {
        const atExtMatch = parsed.pathname.match(/@([a-z0-9]+)$/i);
        if (atExtMatch) {
          ext = atExtMatch[1].toLowerCase();
        }
      }
    }
    if (parsed.hostname === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/')) {
      parsed.searchParams.set('name', 'orig');
      return { url: parsed.toString(), ext };
    }
    if (
      parsed.hostname === 'cdn.bsky.app' &&
      parsed.pathname.includes('/img/feed_thumbnail/')
    ) {
      parsed.pathname = parsed.pathname.replace(
        '/img/feed_thumbnail/',
        '/img/feed_fullsize/'
      );
      return { url: parsed.toString(), ext };
    }
    return { url: rawUrl, ext };
  } catch {
    return { url: rawUrl, ext: 'jpg' };
  }
}

async function saveImageWithDialog(
  contents: Electron.WebContents,
  rawImageUrl: string
): Promise<void> {
  const { url: origUrl, ext } = upgradeToOriginalImageUrl(rawImageUrl);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const saveResult = await dialog.showSaveDialog({
    title: '画像を原寸で保存',
    defaultPath: `x-image-${stamp}.${ext}`,
    filters: [
      { name: 'Images', extensions: [ext, 'jpg', 'jpeg', 'png', 'webp', 'gif'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (saveResult.canceled || !saveResult.filePath) {
    return;
  }
  const response = await contents.session.fetch(origUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch image (${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  await fs.writeFile(saveResult.filePath, Buffer.from(arrayBuffer));
}

function matchAppShortcut(input: Electron.Input): AppShortcutAction | null {
  if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) {
    return null;
  }
  const key = input.key.toLowerCase();
  if (!input.shift && key === 'r') {
    return { type: 'reload-all' };
  }
  if (!input.shift && key === 'n') {
    return { type: 'add-column' };
  }
  if (input.shift && key === 'n') {
    return { type: 'toggle-notification-history' };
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
  if (!input.shift && (key === '/' || key === '?')) {
    return { type: 'open-shortcuts-help' };
  }
  if (!input.shift && /^[1-9]$/.test(key)) {
    return { type: 'focus-column', index: Number.parseInt(key, 10) - 1 };
  }
  return null;
}

function resolveBuildAssetPath(fileName: string): string {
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
  'accounts.google.com',
  'appleid.apple.com',
]);

function getWorkspacePath(): string {
  return path.join(app.getPath('userData'), WORKSPACE_FILE_NAME);
}

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), WINDOW_STATE_FILE_NAME);
}

function isRectVisibleOnAnyDisplay(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
}): boolean {
  const displays = screen.getAllDisplays();
  const minVisibleEdge = 80;
  return displays.some(({ workArea }) => {
    const overlapX =
      Math.min(rect.x + rect.width, workArea.x + workArea.width) -
      Math.max(rect.x, workArea.x);
    const overlapY =
      Math.min(rect.y + rect.height, workArea.y + workArea.height) -
      Math.max(rect.y, workArea.y);
    return overlapX >= minVisibleEdge && overlapY >= minVisibleEdge;
  });
}

function loadWindowState(): WindowState {
  try {
    const raw = fsSync.readFileSync(getWindowStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WindowState>;
    const primaryWorkArea = screen.getPrimaryDisplay().workArea;
    const width = Math.max(
      780,
      Math.min(
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? Math.round(parsed.width)
          : DEFAULT_WINDOW_STATE.width,
        primaryWorkArea.width
      )
    );
    const height = Math.max(
      540,
      Math.min(
        typeof parsed.height === 'number' && Number.isFinite(parsed.height)
          ? Math.round(parsed.height)
          : DEFAULT_WINDOW_STATE.height,
        primaryWorkArea.height
      )
    );
    const isMaximized = Boolean(parsed.isMaximized);

    if (
      typeof parsed.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      const candidate = {
        x: Math.round(parsed.x),
        y: Math.round(parsed.y),
        width,
        height,
      };
      if (isRectVisibleOnAnyDisplay(candidate)) {
        return { ...candidate, isMaximized };
      }
    }

    return { width, height, isMaximized };
  } catch {
    return { ...DEFAULT_WINDOW_STATE };
  }
}

function saveWindowStateSync(state: WindowState): void {
  try {
    const targetPath = getWindowStatePath();
    fsSync.mkdirSync(path.dirname(targetPath), { recursive: true });
    fsSync.writeFileSync(targetPath, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore disk write errors on shutdown
  }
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
    for (const account of cachedAccounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname;
        if (parsed.hostname === originHost) {
          return true;
        }
      }
    }
    return (
      parsed.hostname.endsWith('.x.com') ||
      parsed.hostname.endsWith('.twitter.com') ||
      parsed.hostname.endsWith('.bsky.app') ||
      parsed.hostname.endsWith('.bsky.social') ||
      parsed.hostname.endsWith('.threads.net') ||
      parsed.hostname.endsWith('.threads.com') ||
      parsed.hostname.endsWith('.instagram.com')
    );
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

function getWindowBackgroundColor(resolvedTheme: ResolvedTheme): string {
  switch (resolvedTheme) {
    case 'slate':
      return '#0d1117';
    case 'light':
      return '#f6f6f3';
    case 'paper':
      return '#f3efe6';
    default:
      return '#0b0c0e';
  }
}

function loadInitialThemeSync(): {
  resolvedTheme: ResolvedTheme;
  themeMode: ThemeMode;
} {
  let themeMode: ThemeMode = 'dark';
  try {
    const filePath = getWorkspacePath();
    if (fsSync.existsSync(filePath)) {
      const raw = fsSync.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (
        parsed.theme === 'dark' ||
        parsed.theme === 'slate' ||
        parsed.theme === 'light' ||
        parsed.theme === 'paper' ||
        parsed.theme === 'system'
      ) {
        themeMode = parsed.theme;
      }
    }
  } catch {
    // Fallback to dark theme
  }

  const resolvedTheme: ResolvedTheme =
    themeMode === 'system'
      ? nativeTheme.shouldUseDarkColors
        ? 'dark'
        : 'light'
      : themeMode;

  nativeTheme.themeSource =
    themeMode === 'system'
      ? 'system'
      : resolvedTheme === 'light' || resolvedTheme === 'paper'
        ? 'light'
        : 'dark';

  return { resolvedTheme, themeMode };
}

let currentResolvedTheme: ResolvedTheme = 'dark';

function getTitleBarOverlayOptions(resolvedTheme: ResolvedTheme) {
  switch (resolvedTheme) {
    case 'slate':
      return { color: '#131a24', symbolColor: '#93a4bc', height: 41 };
    case 'light':
      return { color: '#f6f6f3', symbolColor: '#525866', height: 41 };
    case 'paper':
      return { color: '#f3efe6', symbolColor: '#5e574c', height: 41 };
    default:
      return { color: '#121417', symbolColor: '#98a1b0', height: 41 };
  }
}

async function syncNativeThemeAndXCookies(
  resolvedTheme: ResolvedTheme,
  themeMode?: ThemeMode
): Promise<void> {
  currentResolvedTheme = resolvedTheme;
  const isDark = resolvedTheme === 'dark' || resolvedTheme === 'slate';
  nativeTheme.themeSource =
    themeMode === 'system' ? 'system' : isDark ? 'dark' : 'light';

  const nightModeValue = isDark ? '2' : '0';
  const expirationDate = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365;
  let accountsSource = cachedAccounts;
  if (accountsSource.length === 0) {
    try {
      const filePath = getWorkspacePath();
      if (fsSync.existsSync(filePath)) {
        const raw = fsSync.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
        if (Array.isArray(parsed.accounts)) {
          cachedAccounts = parsed.accounts;
          accountsSource = parsed.accounts;
        }
      }
    } catch {
      // Ignore fallback read errors
    }
  }
  const xAccounts = accountsSource.filter((acc) => getAccountService(acc) === 'x');
  await Promise.all(
    xAccounts.map(async (acc) => {
      try {
        const targetSession = session.fromPartition(acc.partition);
        const targets: Array<{ url: string; domain: string }> = [
          { url: 'https://x.com', domain: '.x.com' },
          { url: 'https://twitter.com', domain: '.twitter.com' },
        ];
        await Promise.all(
          targets.map(async ({ url, domain }) => {
            await targetSession.cookies.remove(url, 'night_mode').catch(() => {});
            await targetSession.cookies
              .set({
                url,
                domain,
                name: 'night_mode',
                value: nightModeValue,
                path: '/',
                secure: true,
                sameSite: 'no_restriction',
                expirationDate,
              })
              .catch(() => {});
          })
        );
      } catch {
        // Ignore cookie sync errors for individual partitions
      }
    })
  );
}

async function createMainWindow(): Promise<BrowserWindow> {
  const initialWindowState = loadWindowState();
  const { resolvedTheme: initialTheme } = loadInitialThemeSync();
  currentResolvedTheme = initialTheme;
  let lastNormalBounds = {
    x: initialWindowState.x,
    y: initialWindowState.y,
    width: initialWindowState.width,
    height: initialWindowState.height,
  };
  let saveStateTimer: NodeJS.Timeout | null = null;

  const windowIconPath = resolveBuildAssetPath(
    process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  );
  const windowIcon = nativeImage.createFromPath(windowIconPath);

  const mainWindow = new BrowserWindow({
    x: initialWindowState.x,
    y: initialWindowState.y,
    width: initialWindowState.width,
    height: initialWindowState.height,
    minWidth: 780,
    minHeight: 540,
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

  if (initialWindowState.isMaximized) {
    mainWindow.maximize();
  }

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
    const menuItems: Electron.MenuItemConstructorOptions[] = [];

    if (params.isEditable) {
      menuItems.push(
        { label: '切り取り', role: 'cut', enabled: params.editFlags.canCut },
        { label: 'コピー', role: 'copy', enabled: params.editFlags.canCopy },
        { label: '貼り付け', role: 'paste', enabled: params.editFlags.canPaste },
        { label: 'すべて選択', role: 'selectAll' },
        { type: 'separator' }
      );
    } else if (params.selectionText.trim().length > 0) {
      menuItems.push(
        {
          label: '選択テキストをコピー',
          click: () => clipboard.writeText(params.selectionText),
        },
        { type: 'separator' }
      );
    }

    if (params.mediaType === 'image' && isSafeExternalUrl(params.srcURL)) {
      const { url: origUrl } = upgradeToOriginalImageUrl(params.srcURL);
      menuItems.push(
        {
          label: '画像を原寸で保存…',
          click: () => {
            void saveImageWithDialog(contents, params.srcURL).catch(() => {});
          },
        },
        {
          label: '画像 URL をコピー',
          click: () => clipboard.writeText(origUrl),
        },
        { type: 'separator' }
      );
    }

    if (params.linkURL && isSafeExternalUrl(params.linkURL)) {
      menuItems.push(
        {
          label: 'リンクをコピー',
          click: () => clipboard.writeText(params.linkURL),
        },
        {
          label: 'リンクを外部ブラウザで開く',
          click: () => {
            void shell.openExternal(params.linkURL);
          },
        }
      );
    }

    const linkService = params.linkURL ? detectServiceFromUrl(params.linkURL) : null;
    const pageService = params.pageURL ? detectServiceFromUrl(params.pageURL) : null;
    const openTargetUrl = linkService
      ? params.linkURL
      : pageService
        ? params.pageURL
        : null;
    const openTargetService = linkService ?? pageService;

    if (openTargetUrl && openTargetService) {
      const matchingAccounts = cachedAccounts.filter(
        (account) => getAccountService(account) === openTargetService
      );
      if (matchingAccounts.length > 0) {
        menuItems.push({
          label: linkService
            ? 'このリンクを別アカウントで開く'
            : 'このページを別アカウントで開く',
          submenu: matchingAccounts.map((account) => ({
            label: account.handle ? `${account.name} (@${account.handle})` : account.name,
            click: () => {
              if (primaryWindow && !primaryWindow.isDestroyed()) {
                primaryWindow.webContents.send('column:openUrlInAccount', {
                  accountId: account.id,
                  url: openTargetUrl,
                });
              }
            },
          })),
        });
      }
    }

    if (menuItems.length > 0 && menuItems[menuItems.length - 1].type !== 'separator') {
      menuItems.push({ type: 'separator' });
    }

    if (params.pageURL && isSafeExternalUrl(params.pageURL)) {
      menuItems.push({
        label: 'ページ URL をコピー',
        click: () => clipboard.writeText(params.pageURL),
      });
    }

    menuItems.push(
      {
        label: '戻る',
        enabled: contents.navigationHistory.canGoBack(),
        click: () => contents.navigationHistory.goBack(),
      },
      {
        label: '再読み込み',
        click: () => contents.reload(),
      }
    );

    const menu = Menu.buildFromTemplate(menuItems);
    menu.popup({ window: primaryWindow ?? undefined });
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

ipcMain.handle('workspace:load', async (): Promise<WorkspaceState | null> => {
  try {
    const raw = await fs.readFile(getWorkspacePath(), 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.accounts) && Array.isArray(parsed.columns)) {
      minimizeToTrayEnabled = Boolean(parsed.minimizeToTray);
      cachedAccounts = parsed.accounts;
      refreshTrayMenu();
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
});

ipcMain.handle('workspace:save', async (_event, state: WorkspaceState): Promise<void> => {
  const prevXIds = new Set(
    cachedAccounts
      .filter((acc) => getAccountService(acc) === 'x')
      .map((acc) => acc.id)
  );
  if (Array.isArray(state?.accounts)) {
    cachedAccounts = state.accounts;
    const hasNewX = state.accounts.some(
      (acc) => getAccountService(acc) === 'x' && !prevXIds.has(acc.id)
    );
    if (hasNewX) {
      void syncNativeThemeAndXCookies(currentResolvedTheme, state.theme).catch(() => {});
    }
  }
  const targetPath = getWorkspacePath();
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
    const notification = new Notification({
      title,
      body,
      icon: resolveBuildAssetPath('icon.png'),
      silent: Boolean(payload?.silent),
    });
    notification.on('click', () => {
      focusPrimaryWindow();
    });
    notification.show();
  }
);

ipcMain.handle(
  'compose:open',
  async (
    _event,
    params: {
      partition: string;
      accountName: string;
      service?: ServiceKind;
      instanceUrl?: string;
      initialText?: string;
      windowOffset?: number;
    }
  ): Promise<void> => {
    if (!params?.partition || !params.partition.startsWith('persist:account-')) {
      throw new Error('Invalid partition identifier');
    }
    const service = getAccountService({ service: params.service });
    const composeUrl = getServiceComposeUrl(
      service,
      params.instanceUrl,
      params.initialText
    );
    const windowIconPath = resolveBuildAssetPath(
      process.platform === 'win32' ? 'icon.ico' : 'icon.png'
    );
    const windowIcon = nativeImage.createFromPath(windowIconPath);

    const offset =
      typeof params.windowOffset === 'number' && Number.isFinite(params.windowOffset)
        ? Math.max(0, Math.min(240, Math.round(params.windowOffset)))
        : 0;
    const width = 600;
    const height = 520;
    const primaryBounds = primaryWindow && !primaryWindow.isDestroyed()
      ? primaryWindow.getBounds()
      : screen.getPrimaryDisplay().workArea;
    const workArea = screen.getDisplayMatching(primaryBounds).workArea;
    const rawX = Math.round(primaryBounds.x + (primaryBounds.width - width) / 2 + offset);
    const rawY = Math.round(primaryBounds.y + (primaryBounds.height - height) / 2 + offset);
    const maxX = Math.max(workArea.x, workArea.x + workArea.width - width);
    const maxY = Math.max(workArea.y, workArea.y + workArea.height - height);
    const x = Math.min(maxX, Math.max(workArea.x, rawX));
    const y = Math.min(maxY, Math.max(workArea.y, rawY));

    const composeWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: 460,
      minHeight: 380,
      backgroundColor: getWindowBackgroundColor(currentResolvedTheme),
      autoHideMenuBar: true,
      title: `[${SERVICE_META[service].label} / ${params.accountName || 'Account'}] 新規ポスト - MultiTimeline`,
      icon: windowIcon.isEmpty() ? undefined : windowIcon,
      webPreferences: {
        partition: params.partition,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    const cleanUa = getCleanChromeUserAgent(composeWindow.webContents.getUserAgent());
    composeWindow.webContents.setUserAgent(cleanUa);
    composeWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });

    const closeAfterPostIfHome = (_navEvent: Electron.Event, nextUrl: string) => {
      try {
        const parsed = new URL(nextUrl);
        if (
          service === 'x' &&
          (parsed.hostname === 'x.com' || parsed.hostname === 'twitter.com') &&
          parsed.pathname === '/home'
        ) {
          if (!composeWindow.isDestroyed()) {
            composeWindow.close();
          }
        }
      } catch {
        // Ignore invalid URLs
      }
    };

    composeWindow.webContents.on('did-navigate-in-page', closeAfterPostIfHome);
    composeWindow.webContents.on('did-navigate', closeAfterPostIfHome);

    if (service === 'bluesky') {
      composeWindow.webContents.on('did-finish-load', () => {
        if (composeWindow.isDestroyed()) {
          return;
        }
        void composeWindow.webContents
          .executeJavaScript(`
            (() => {
              if (window.__mtBskyComposeWatcher) return;
              window.__mtBskyComposeWatcher = true;
              let composerSeen = false;
              let autoClickTried = false;

              const findComposer = () =>
                document.querySelector('[data-testid="composerPublishBtn"], [data-testid="richtext-input"]');

              const tryOpenComposer = () => {
                if (autoClickTried || findComposer()) return;
                const trigger = document.querySelector(
                  '[data-testid="composeFAB"], [data-testid="leftNavComposeBtn"], button[aria-label="New post"], button[aria-label="新しい投稿"]'
                );
                if (trigger && typeof trigger.click === 'function') {
                  autoClickTried = true;
                  trigger.click();
                }
              };

              window.setTimeout(tryOpenComposer, 1200);

              const poll = window.setInterval(() => {
                const openNow = Boolean(findComposer());
                if (openNow) {
                  composerSeen = true;
                  return;
                }
                if (composerSeen) {
                  window.clearInterval(poll);
                  window.close();
                }
              }, 500);
            })();
          `)
          .catch(() => {});
      });
    }

    await composeWindow.loadURL(composeUrl);
  }
);

ipcMain.handle('tray:setMinimizeToTray', async (_event, enabled: boolean): Promise<void> => {
  minimizeToTrayEnabled = Boolean(enabled);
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

ipcMain.handle('workspace:export', async (_event, state: WorkspaceState): Promise<boolean> => {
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
});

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
    const currentPath = getWorkspacePath();
    const backupPath = path.join(app.getPath('userData'), 'workspace.backup.json');
    try {
      await fs.copyFile(currentPath, backupPath);
    } catch {
      // Ignore if current workspace file does not exist yet
    }
    cachedAccounts = parsed.accounts;
    return parsed;
  }
  throw new Error('無効なワークスペースJSON形式です');
});

ipcMain.handle(
  'window:setThemeOverlay',
  async (
    _event,
    resolvedTheme: ResolvedTheme,
    themeMode?: ThemeMode
  ): Promise<void> => {
    await syncNativeThemeAndXCookies(resolvedTheme, themeMode);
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

const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/son1do/MultiTimeline/releases/latest';
const GITHUB_RELEASES_FALLBACK_URL =
  'https://github.com/son1do/MultiTimeline/releases/latest';

function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

ipcMain.handle('app:checkUpdate', async (): Promise<AppUpdateInfo> => {
  const currentVersion = app.getVersion();
  const checkedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(GITHUB_RELEASES_API_URL, {
      headers: {
        'User-Agent': `MultiTimeline/${currentVersion}`,
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as {
      tag_name?: string;
      html_url?: string;
    };
    const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://')
        ? data.html_url
        : GITHUB_RELEASES_FALLBACK_URL;
    return {
      currentVersion,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseUrl,
      checkedAt,
    };
  } catch (err) {
    let errorMessage = '確認に失敗しました';
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        errorMessage = '接続がタイムアウトしました';
      } else if (err.message.includes('HTTP 403')) {
        errorMessage = 'API 利用制限に達しました。しばらくしてからお試しください';
      } else if (err.message.includes('HTTP 404')) {
        errorMessage = '公開リリースが見つかりませんでした';
      } else if (/HTTP 5\d\d/.test(err.message)) {
        errorMessage = 'GitHub サーバーが一時的に応答していません';
      } else if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(err.message)) {
        errorMessage = 'ネットワークに接続できませんでした';
      }
    }
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: GITHUB_RELEASES_FALLBACK_URL,
      checkedAt,
      error: errorMessage,
    };
  } finally {
    clearTimeout(timeout);
  }
});

app.setAppUserModelId(APP_USER_MODEL_ID);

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
