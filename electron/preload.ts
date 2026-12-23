import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppShortcutAction,
  DesktopBridge,
  DesktopNotificationPayload,
  FeedbackSubmissionPayload,
  MediaGalleryPayload,
  NotificationClickPayload,
  OpenUrlInAccountPayload,
  ReadLaterAddPayload,
  ResolvedTheme,
  ServiceKind,
  ThemeMode,
  TrayActionPayload,
  UpdateDownloadProgress,
  WebViewZoomChangedPayload,
  WorkspaceState,
} from '../shared/types';

const desktopBridge: DesktopBridge = {
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (state: WorkspaceState) => ipcRenderer.invoke('workspace:save', state),
  exportWorkspace: (state: WorkspaceState) => ipcRenderer.invoke('workspace:export', state),
  importWorkspace: () => ipcRenderer.invoke('workspace:import'),
  exportEncryptedWorkspace: (state: WorkspaceState, password: string) =>
    ipcRenderer.invoke('workspace:exportEncrypted', state, password),
  importEncryptedWorkspace: (password: string) =>
    ipcRenderer.invoke('workspace:importEncrypted', password),
  listWorkspaceBackups: () => ipcRenderer.invoke('workspace:listBackups'),
  restoreWorkspaceBackup: (backupId: string) =>
    ipcRenderer.invoke('workspace:restoreBackup', backupId),
  clearAccountSession: (partition: string) => ipcRenderer.invoke('session:clear', partition),
  getSessionCacheSize: (partition: string) =>
    ipcRenderer.invoke('session:getCacheSize', partition),
  clearSessionCache: (partition: string) =>
    ipcRenderer.invoke('session:clearCache', partition),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  showNotification: (payload: DesktopNotificationPayload) =>
    ipcRenderer.invoke('notification:show', payload),
  openQuickPost: (params: {
    partition: string;
    accountName: string;
    service: ServiceKind;
    instanceUrl?: string;
    initialText?: string;
    windowOffset?: number;
  }) => ipcRenderer.invoke('compose:open', params),
  openAccountLoginWindow: (params: {
    partition: string;
    accountName: string;
    service: ServiceKind;
    url: string;
  }) => ipcRenderer.invoke('account:openLoginWindow', params),
  setMinimizeToTray: (enabled: boolean) =>
    ipcRenderer.invoke('tray:setMinimizeToTray', enabled),
  setAlwaysOnTop: (enabled: boolean) =>
    ipcRenderer.invoke('window:setAlwaysOnTop', enabled),
  setTrayDndState: (active: boolean) =>
    ipcRenderer.invoke('tray:setDndState', active),
  setTrayUnreadBadge: (hasUnread: boolean, count?: number) =>
    ipcRenderer.invoke('tray:setUnreadBadge', hasUnread, count),
  setWindowThemeOverlay: (resolvedTheme: ResolvedTheme, themeMode?: ThemeMode) =>
    ipcRenderer.invoke('window:setThemeOverlay', resolvedTheme, themeMode),
  getAutoStart: () => ipcRenderer.invoke('startup:get'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('startup:set', enabled),
  onAppShortcut: (listener: (action: AppShortcutAction) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, action: AppShortcutAction) => {
      listener(action);
    };
    ipcRenderer.on('app:shortcut', wrapped);
    return () => {
      ipcRenderer.removeListener('app:shortcut', wrapped);
    };
  },
  onSystemResume: (listener: () => void) => {
    const wrapped = () => {
      listener();
    };
    ipcRenderer.on('system:resume', wrapped);
    return () => {
      ipcRenderer.removeListener('system:resume', wrapped);
    };
  },
  onMinimizeToTrayChanged: (listener: (enabled: boolean) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, enabled: boolean) => {
      listener(Boolean(enabled));
    };
    ipcRenderer.on('tray:minimizeToTrayChanged', wrapped);
    return () => {
      ipcRenderer.removeListener('tray:minimizeToTrayChanged', wrapped);
    };
  },
  onAlwaysOnTopChanged: (listener: (enabled: boolean) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, enabled: boolean) => {
      listener(Boolean(enabled));
    };
    ipcRenderer.on('window:alwaysOnTopChanged', wrapped);
    return () => {
      ipcRenderer.removeListener('window:alwaysOnTopChanged', wrapped);
    };
  },
  onTrayAction: (listener: (action: TrayActionPayload) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, action: TrayActionPayload) => {
      listener(action);
    };
    ipcRenderer.on('tray:action', wrapped);
    return () => {
      ipcRenderer.removeListener('tray:action', wrapped);
    };
  },
  onOpenUrlInAccount: (listener: (payload: OpenUrlInAccountPayload) => void) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: OpenUrlInAccountPayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('column:openUrlInAccount', wrapped);
    return () => {
      ipcRenderer.removeListener('column:openUrlInAccount', wrapped);
    };
  },
  onWebViewZoomChanged: (listener: (payload: WebViewZoomChangedPayload) => void) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: WebViewZoomChangedPayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('webview:zoomChanged', wrapped);
    return () => {
      ipcRenderer.removeListener('webview:zoomChanged', wrapped);
    };
  },
  onNotificationClick: (listener: (payload: NotificationClickPayload) => void) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: NotificationClickPayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('notification:clicked', wrapped);
    return () => {
      ipcRenderer.removeListener('notification:clicked', wrapped);
    };
  },
  onOpenMediaGallery: (listener: (payload: MediaGalleryPayload) => void) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: MediaGalleryPayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('media:openGallery', wrapped);
    return () => {
      ipcRenderer.removeListener('media:openGallery', wrapped);
    };
  },
  onAddReadLaterItem: (listener: (payload: ReadLaterAddPayload) => void) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: ReadLaterAddPayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('readLater:add', wrapped);
    return () => {
      ipcRenderer.removeListener('readLater:add', wrapped);
    };
  },
  saveImageFromUrl: (
    url: string,
    service?: ServiceKind | null,
    webContentsId?: number | null
  ) => ipcRenderer.invoke('media:saveImage', url, service ?? null, webContentsId ?? null),
  copyImageFromUrl: (url: string, webContentsId?: number | null) =>
    ipcRenderer.invoke('media:copyImage', url, webContentsId ?? null),
  fetchRssFeed: (url: string) => ipcRenderer.invoke('rss:fetch', url),
  isFeedbackConfigured: () => ipcRenderer.invoke('feedback:isConfigured'),
  submitFeedback: (payload: FeedbackSubmissionPayload) =>
    ipcRenderer.invoke('feedback:submit', payload),
  checkAppUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  downloadAndInstallUpdate: (downloadUrl: string, assetName?: string) =>
    ipcRenderer.invoke('app:downloadAndInstallUpdate', downloadUrl, assetName),
  onUpdateDownloadProgress: (
    listener: (progress: UpdateDownloadProgress) => void
  ) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      progress: UpdateDownloadProgress
    ) => {
      listener(progress);
    };
    ipcRenderer.on('update:downloadProgress', wrapped);
    return () => {
      ipcRenderer.removeListener('update:downloadProgress', wrapped);
    };
  },
  getMemoryMetrics: () => ipcRenderer.invoke('app:getMemoryMetrics'),
  reloadWebContents: (webContentsId: number) =>
    ipcRenderer.invoke('app:reloadWebContents', webContentsId),
  getPlatform: () => process.platform,
};

contextBridge.exposeInMainWorld('desktop', desktopBridge);
