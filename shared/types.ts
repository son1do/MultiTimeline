export type AccentColorId =
  | 'cobalt'
  | 'sky'
  | 'teal'
  | 'sage'
  | 'lime'
  | 'amber'
  | 'tangerine'
  | 'coral'
  | 'crimson'
  | 'rose'
  | 'plum'
  | 'indigo'
  | 'bronze'
  | 'slate';

export type ServiceKind =
  | 'x'
  | 'bluesky'
  | 'threads'
  | 'mastodon'
  | 'misskey'
  | 'instagram'
  | 'reddit'
  | 'tumblr';

export type ColumnViewKind =
  | 'home'
  | 'notifications'
  | 'search'
  | 'lists'
  | 'bookmarks'
  | 'messages'
  | 'custom';

export type AutoRefreshInterval = 0 | 60 | 180 | 300 | 600;

export type ResolvedTheme = 'dark' | 'slate' | 'light' | 'paper';

export type ThemeMode = ResolvedTheme | 'system';

export type WebViewFontPreset =
  | 'default'
  | 'yu-gothic'
  | 'biz-udpgothic'
  | 'meiryo'
  | 'system-sans';


export interface AccountProfile {
  id: string;
  name: string;
  handle: string;
  service?: ServiceKind;
  instanceUrl?: string;
  color: AccentColorId;
  partition: string;
  defaultReadOnly: boolean;
  notificationsEnabled?: boolean;
  dmNotificationsEnabled?: boolean;
  createdAt: number;
}

export interface UnreadCounts {
  notifications: number;
  dm: number;
}

export type NotificationCategory = 'reply' | 'like' | 'repost' | 'follow' | 'other';

export type NotificationSoundPreset = 'default' | 'chime' | 'pop' | 'bell' | 'none';

export interface NotificationPreferences {
  categories: {
    reply: boolean;
    like: boolean;
    repost: boolean;
    follow: boolean;
  };
  silentNotifications: boolean;
  silentDm: boolean;
  soundPreset?: NotificationSoundPreset;
  alertSoundPreset?: NotificationSoundPreset;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  categories: {
    reply: true,
    like: true,
    repost: true,
    follow: true,
  },
  silentNotifications: false,
  silentDm: false,
  soundPreset: 'default',
};

export interface NotificationFeedItem {
  id: string;
  category: NotificationCategory;
  summary: string;
}

export interface DesktopNotificationPayload {
  title: string;
  body: string;
  silent?: boolean;
  accountId?: string;
  kind?: 'notifications' | 'dm';
}

export interface NotificationClickPayload {
  accountId: string;
  kind?: 'notifications' | 'dm';
}

export interface NotificationHistoryEntry {
  id: string;
  accountId: string;
  accountName: string;
  accountColor: AccentColorId;
  service: ServiceKind;
  kind: 'notifications' | 'dm';
  category?: NotificationCategory;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
}

export type AppShortcutAction =
  | { type: 'reload-all' }
  | { type: 'scroll-all-top' }
  | { type: 'add-column' }
  | { type: 'toggle-active-readonly' }
  | { type: 'open-quick-post' }
  | { type: 'open-cross-search' }
  | { type: 'open-shortcuts-help' }
  | { type: 'toggle-notification-history' }
  | { type: 'toggle-read-later' }
  | { type: 'find-in-column' }
  | { type: 'move-column'; direction: -1 | 1 }
  | { type: 'history-back' }
  | { type: 'history-forward' }
  | { type: 'switch-preset'; index: number }
  | { type: 'focus-column'; index: number };

export const MIN_COLUMN_ZOOM = 0.75;
export const MAX_COLUMN_ZOOM = 1.3;
export const COLUMN_ZOOM_STEP = 0.05;

export function clampColumnZoom(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  const clamped = Math.min(MAX_COLUMN_ZOOM, Math.max(MIN_COLUMN_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export type FeedbackCategory = 'bug' | 'feature' | 'other';

export interface FeedbackSubmissionPayload {
  category: FeedbackCategory;
  title: string;
  description: string;
  contact?: string;
  diagnostics?: string;
}

export interface FeedbackSubmissionResult {
  ok: boolean;
  error?: string;
  notConfigured?: boolean;
}

export interface RssFeedItem {
  title: string;
  link: string;
  publishedAt?: string;
  summary?: string;
  thumbnailUrl?: string;
}

export interface RssFeedResult {
  feedTitle: string;
  items: RssFeedItem[];
  fetchedAt: number;
  error?: string;
}

export interface TimelineColumn {
  id: string;
  accountId: string;
  title: string;
  customLabel?: string;
  viewKind: ColumnViewKind;
  url: string;
  rssFeedUrl?: string;
  width: number;
  readOnly: boolean;
  compactMode: boolean;
  muted?: boolean;
  mutedUntil?: number | null;
  cleanMode?: boolean;
  mediaOnly?: boolean;
  zoomFactor?: number;
  autoRefreshSec: AutoRefreshInterval;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  columns: TimelineColumn[];
  hiddenAccountIds?: string[];
}

export interface UrlBookmark {
  id: string;
  label: string;
  url: string;
  service?: ServiceKind;
  createdAt: number;
}

export interface DndSchedule {
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface ReadLaterItem {
  id: string;
  url: string;
  title: string;
  snippet?: string;
  note?: string;
  service?: ServiceKind | null;
  savedAt: number;
}

export interface ReadLaterAddPayload {
  url: string;
  title: string;
  snippet?: string;
  service?: ServiceKind | null;
}

export interface WorkspaceState {
  version: 1;
  theme: ThemeMode;
  webviewFontPreset?: WebViewFontPreset;
  unifyBackgroundTheme?: boolean;
  quietColumnHeaders?: boolean;
  sleepHiddenColumns?: boolean;
  xPassiveRefreshOnly?: boolean;
  backgroundAutoRefresh?: boolean;
  memoryLimitMB?: number;
  autoCleanCacheLimitMB?: number;
  minimizeToTray?: boolean;
  alwaysOnTop?: boolean;
  /** null/undefined: OFF, -1: 手動解除まで ON, >0: 指定時刻(ms)まで ON */
  dndUntil?: number | null;
  dndSchedule?: DndSchedule;
  mutedKeywords?: string[];
  alertKeywords?: string[];
  notificationPreferences?: NotificationPreferences;
  accounts: AccountProfile[];
  columns: TimelineColumn[];
  presets?: WorkspacePreset[];
  activePresetId?: string;
  urlBookmarks?: UrlBookmark[];
  readLaterItems?: ReadLaterItem[];
}

export type TrayActionPayload =
  | 'toggle-dnd'
  | 'reload-all'
  | 'open-quick-post'
  | { type: 'switch-preset'; presetId: string };

export interface OpenUrlInAccountPayload {
  accountId: string;
  url: string;
}

export interface DesktopBridge {
  loadWorkspace: () => Promise<WorkspaceState | null>;
  saveWorkspace: (state: WorkspaceState) => Promise<void>;
  exportWorkspace: (state: WorkspaceState) => Promise<boolean>;
  importWorkspace: () => Promise<WorkspaceState | null>;
  exportEncryptedWorkspace: (
    state: WorkspaceState,
    password: string
  ) => Promise<boolean>;
  importEncryptedWorkspace: (password: string) => Promise<WorkspaceState | null>;
  listWorkspaceBackups: () => Promise<WorkspaceBackupInfo[]>;
  restoreWorkspaceBackup: (backupId: string) => Promise<WorkspaceState | null>;
  clearAccountSession: (partition: string) => Promise<void>;
  getSessionCacheSize: (partition: string) => Promise<number>;
  clearSessionCache: (partition: string) => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  showNotification: (payload: DesktopNotificationPayload) => Promise<void>;
  openQuickPost: (params: {
    partition: string;
    accountName: string;
    service: ServiceKind;
    instanceUrl?: string;
    initialText?: string;
    windowOffset?: number;
  }) => Promise<void>;
  openAccountLoginWindow: (params: {
    partition: string;
    accountName: string;
    service: ServiceKind;
    url: string;
  }) => Promise<void>;
  setMinimizeToTray: (enabled: boolean) => Promise<void>;
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  setTrayDndState: (active: boolean) => Promise<void>;
  setTrayUnreadBadge: (hasUnread: boolean, count?: number) => Promise<void>;
  setWindowThemeOverlay: (
    resolvedTheme: ResolvedTheme,
    themeMode?: ThemeMode
  ) => Promise<void>;
  getAutoStart: () => Promise<boolean>;
  setAutoStart: (enabled: boolean) => Promise<boolean>;
  onAppShortcut: (listener: (action: AppShortcutAction) => void) => () => void;
  onSystemResume: (listener: () => void) => () => void;
  onMinimizeToTrayChanged: (listener: (enabled: boolean) => void) => () => void;
  onAlwaysOnTopChanged: (listener: (enabled: boolean) => void) => () => void;
  onTrayAction: (listener: (action: TrayActionPayload) => void) => () => void;
  onOpenUrlInAccount: (listener: (payload: OpenUrlInAccountPayload) => void) => () => void;
  onWebViewZoomChanged: (
    listener: (payload: WebViewZoomChangedPayload) => void
  ) => () => void;
  onNotificationClick: (
    listener: (payload: NotificationClickPayload) => void
  ) => () => void;
  onOpenMediaGallery: (
    listener: (payload: MediaGalleryPayload) => void
  ) => () => void;
  onAddReadLaterItem: (
    listener: (payload: ReadLaterAddPayload) => void
  ) => () => void;
  saveImageFromUrl: (
    url: string,
    service?: ServiceKind | null,
    webContentsId?: number | null
  ) => Promise<boolean>;
  copyImageFromUrl: (
    url: string,
    webContentsId?: number | null
  ) => Promise<boolean>;
  fetchRssFeed: (url: string) => Promise<RssFeedResult>;
  isFeedbackConfigured: () => Promise<boolean>;
  submitFeedback: (
    payload: FeedbackSubmissionPayload
  ) => Promise<FeedbackSubmissionResult>;
  checkAppUpdate: () => Promise<AppUpdateInfo>;
  downloadAndInstallUpdate: (
    downloadUrl: string,
    assetName?: string
  ) => Promise<UpdateDownloadProgress>;
  onUpdateDownloadProgress: (
    listener: (progress: UpdateDownloadProgress) => void
  ) => () => void;
  getMemoryMetrics: () => Promise<AppMemoryMetrics>;
  reloadWebContents: (webContentsId: number) => Promise<boolean>;
  getPlatform: () => string;
}

export interface WebViewMemoryEntry {
  webContentsId: number;
  url: string;
  title: string;
  workingSetKB: number;
}

export interface AppMemoryMetrics {
  totalWorkingSetKB: number;
  processCount: number;
  webviewWorkingSetKB: number;
  webviews: WebViewMemoryEntry[];
  sampledAt: number;
}

export interface ColumnLoadMetric {
  columnId: string;
  label: string;
  service: ServiceKind;
  loadMs: number;
  updatedAt: number;
}

export interface WorkspaceBackupInfo {
  id: string;
  timestamp: number;
  accountCount: number;
  columnCount: number;
  presetCount: number;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  downloadUrl?: string;
  assetName?: string;
  checkedAt: number;
  error?: string;
}

export interface UpdateDownloadProgress {
  status: 'downloading' | 'ready' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  filePath?: string;
  error?: string;
}

export interface MediaGalleryPayload {
  images: string[];
  fallbackImages?: string[];
  initialIndex: number;
  service?: ServiceKind | null;
  webContentsId?: number;
}

export interface WebViewZoomChangedPayload {
  webContentsId: number;
  direction: 'in' | 'out';
}


export { THEME_META, ACCENT_COLORS, ACCENT_COLOR_ORDER } from './themes';
export {
  SERVICE_ORDER,
  SERVICE_META,
  SERVICE_CHAR_LIMITS,
  countServiceChars,
  getAccountService,
  normalizeInstanceOrigin,
  getServiceViewPresets,
  getServiceSearchUrl,
  getServiceComposeUrl,
  stripTrackingParams,
  VIEW_PRESETS,
} from './services';
