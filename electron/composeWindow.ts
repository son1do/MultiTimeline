import { BrowserWindow, nativeImage, screen, shell } from 'electron';
import type { ResolvedTheme, ServiceKind } from '../shared/types';
import {
  getAccountService,
  getServiceComposeUrl,
  SERVICE_META,
} from '../shared/types';
import { getWindowBackgroundColor } from './themeSync';

export interface AccountLoginWindowParams {
  partition: string;
  accountName: string;
  service: ServiceKind;
  url: string;
}

export interface OpenAccountLoginWindowContext {
  resolvedTheme: ResolvedTheme;
  isSafeExternalUrl: (rawUrl: string) => boolean;
  resolveBuildAssetPath: (fileName: string) => string;
  getCleanChromeUserAgent: (rawUa: string) => string;
}

export async function openAccountLoginWindow(
  params: AccountLoginWindowParams,
  ctx: OpenAccountLoginWindowContext
): Promise<void> {
  if (!params?.partition || !params.partition.startsWith('persist:account-')) {
    throw new Error('Invalid partition identifier');
  }
  if (!ctx.isSafeExternalUrl(params.url)) {
    throw new Error('Invalid URL');
  }

  const windowIconPath = ctx.resolveBuildAssetPath(
    process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  );
  const windowIcon = nativeImage.createFromPath(windowIconPath);
  const serviceLabel = SERVICE_META[params.service]?.label ?? params.service;

  const loginWindow = new BrowserWindow({
    width: 1024,
    height: 780,
    minWidth: 520,
    minHeight: 480,
    backgroundColor: getWindowBackgroundColor(ctx.resolvedTheme),
    autoHideMenuBar: true,
    title: `[${serviceLabel} / ${params.accountName || 'Account'}] ログイン - MultiTimeline`,
    icon: windowIcon.isEmpty() ? undefined : windowIcon,
    webPreferences: {
      partition: params.partition,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const cleanUa = ctx.getCleanChromeUserAgent(loginWindow.webContents.getUserAgent());
  loginWindow.webContents.setUserAgent(cleanUa);
  loginWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!ctx.isSafeExternalUrl(url)) {
      return { action: 'deny' };
    }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        autoHideMenuBar: true,
        webPreferences: {
          partition: params.partition,
          contextIsolation: true,
          nodeIntegration: false,
        },
      },
    };
  });

  const closedPromise = new Promise<void>((resolve) => {
    loginWindow.once('closed', () => resolve());
  });

  try {
    await loginWindow.loadURL(params.url);
  } catch (error) {
    if (!loginWindow.isDestroyed()) {
      throw error;
    }
    return;
  }

  if (!loginWindow.isDestroyed()) {
    await closedPromise;
  }
}

export interface QuickPostWindowParams {
  partition: string;
  accountName: string;
  service?: ServiceKind;
  instanceUrl?: string;
  initialText?: string;
  windowOffset?: number;
}

export interface OpenQuickPostWindowContext {
  primaryWindow: BrowserWindow | null;
  resolvedTheme: ResolvedTheme;
  isSafeExternalUrl: (rawUrl: string) => boolean;
  getCleanChromeUserAgent: (rawUa: string) => string;
  resolveBuildAssetPath: (fileName: string) => string;
}

export async function openQuickPostWindow(
  params: QuickPostWindowParams,
  ctx: OpenQuickPostWindowContext
): Promise<void> {
  if (!params?.partition || !params.partition.startsWith('persist:account-')) {
    throw new Error('Invalid partition identifier');
  }
  const service = getAccountService({ service: params.service });
  const composeUrl = getServiceComposeUrl(
    service,
    params.instanceUrl,
    params.initialText
  );
  const windowIconPath = ctx.resolveBuildAssetPath(
    process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  );
  const windowIcon = nativeImage.createFromPath(windowIconPath);

  const offset =
    typeof params.windowOffset === 'number' && Number.isFinite(params.windowOffset)
      ? Math.max(0, Math.min(240, Math.round(params.windowOffset)))
      : 0;
  const width = 600;
  const height = 520;
  const primaryBounds =
    ctx.primaryWindow && !ctx.primaryWindow.isDestroyed()
      ? ctx.primaryWindow.getBounds()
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
    backgroundColor: getWindowBackgroundColor(ctx.resolvedTheme),
    autoHideMenuBar: true,
    title: `[${SERVICE_META[service].label} / ${params.accountName || 'Account'}] 新規ポスト - MultiTimeline`,
    icon: windowIcon.isEmpty() ? undefined : windowIcon,
    webPreferences: {
      partition: params.partition,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const cleanUa = ctx.getCleanChromeUserAgent(composeWindow.webContents.getUserAgent());
  composeWindow.webContents.setUserAgent(cleanUa);
  composeWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (ctx.isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  let sawXComposePage = false;
  const closeAfterPostIfHome = (_navEvent: Electron.Event, nextUrl: string) => {
    try {
      const parsed = new URL(nextUrl);
      if (
        service === 'x' &&
        (parsed.hostname === 'x.com' || parsed.hostname === 'twitter.com')
      ) {
        if (
          parsed.pathname.startsWith('/compose') ||
          parsed.pathname.startsWith('/intent/')
        ) {
          sawXComposePage = true;
          return;
        }
        if (sawXComposePage && parsed.pathname === '/home') {
          if (!composeWindow.isDestroyed()) {
            composeWindow.close();
          }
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

            const startedAt = Date.now();
            const MAX_WATCH_MS = 15 * 60 * 1000;
            const poll = window.setInterval(() => {
              if (Date.now() - startedAt > MAX_WATCH_MS) {
                window.clearInterval(poll);
                return;
              }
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
            window.addEventListener('beforeunload', () => {
              window.clearInterval(poll);
            });
          })();
        `)
        .catch(() => {});
    });
  }

  await composeWindow.loadURL(composeUrl);
}
