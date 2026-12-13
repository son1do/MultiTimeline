export type AccentColorId = 'cobalt' | 'amber' | 'sage' | 'coral' | 'slate' | 'plum';

export type ServiceKind = 'x' | 'bluesky' | 'threads' | 'mastodon' | 'misskey';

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

export const THEME_META: Record<
  ThemeMode,
  {
    label: string;
    isDark: boolean;
    previewBg: string;
    previewSurface: string;
    previewAccent: string;
    previewBorder: string;
  }
> = {
  dark: {
    label: 'Obsidian',
    isDark: true,
    previewBg: '#101215',
    previewSurface: '#171a1f',
    previewAccent: '#5e8ef7',
    previewBorder: '#2c313b',
  },
  slate: {
    label: 'Midnight Slate',
    isDark: true,
    previewBg: '#111720',
    previewSurface: '#192230',
    previewAccent: '#6ea2f8',
    previewBorder: '#2a394e',
  },
  light: {
    label: 'Crisp Light',
    isDark: false,
    previewBg: '#ffffff',
    previewSurface: '#ecece7',
    previewAccent: '#2563eb',
    previewBorder: '#d2d2ca',
  },
  paper: {
    label: 'Warm Paper',
    isDark: false,
    previewBg: '#faf7f0',
    previewSurface: '#eae3d5',
    previewAccent: '#b46927',
    previewBorder: '#d8d1c3',
  },
  system: {
    label: 'OS 連動',
    isDark: true,
    previewBg: '#101215',
    previewSurface: '#f6f6f3',
    previewAccent: '#5e8ef7',
    previewBorder: '#8692a6',
  },
};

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

export interface NotificationPreferences {
  categories: {
    reply: boolean;
    like: boolean;
    repost: boolean;
    follow: boolean;
  };
  silentNotifications: boolean;
  silentDm: boolean;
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
  | { type: 'find-in-column' }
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

export interface TimelineColumn {
  id: string;
  accountId: string;
  title: string;
  viewKind: ColumnViewKind;
  url: string;
  width: number;
  readOnly: boolean;
  compactMode: boolean;
  muted?: boolean;
  cleanMode?: boolean;
  zoomFactor?: number;
  autoRefreshSec: AutoRefreshInterval;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  columns: TimelineColumn[];
  hiddenAccountIds?: string[];
}

export interface WorkspaceState {
  version: 1;
  theme: ThemeMode;
  unifyBackgroundTheme?: boolean;
  quietColumnHeaders?: boolean;
  minimizeToTray?: boolean;
  mutedKeywords?: string[];
  notificationPreferences?: NotificationPreferences;
  accounts: AccountProfile[];
  columns: TimelineColumn[];
  presets?: WorkspacePreset[];
  activePresetId?: string;
}

export interface OpenUrlInAccountPayload {
  accountId: string;
  url: string;
}

export interface DesktopBridge {
  loadWorkspace: () => Promise<WorkspaceState | null>;
  saveWorkspace: (state: WorkspaceState) => Promise<void>;
  exportWorkspace: (state: WorkspaceState) => Promise<boolean>;
  importWorkspace: () => Promise<WorkspaceState | null>;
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
  onOpenUrlInAccount: (listener: (payload: OpenUrlInAccountPayload) => void) => () => void;
  onWebViewZoomChanged: (
    listener: (payload: WebViewZoomChangedPayload) => void
  ) => () => void;
  checkAppUpdate: () => Promise<AppUpdateInfo>;
  getPlatform: () => string;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  checkedAt: number;
  error?: string;
}

export interface WebViewZoomChangedPayload {
  webContentsId: number;
  direction: 'in' | 'out';
}

export const ACCENT_COLORS: Record<
  AccentColorId,
  { label: string; hex: string; mutedHex: string }
> = {
  cobalt: { label: 'Cobalt', hex: '#4B83F0', mutedHex: 'rgba(75, 131, 240, 0.14)' },
  amber: { label: 'Amber', hex: '#D99B26', mutedHex: 'rgba(217, 155, 38, 0.14)' },
  sage: { label: 'Sage', hex: '#4E9F72', mutedHex: 'rgba(78, 159, 114, 0.14)' },
  coral: { label: 'Coral', hex: '#D96B59', mutedHex: 'rgba(217, 107, 89, 0.14)' },
  slate: { label: 'Slate', hex: '#8692A6', mutedHex: 'rgba(134, 146, 166, 0.14)' },
  plum: { label: 'Plum', hex: '#9D73C9', mutedHex: 'rgba(157, 115, 201, 0.14)' },
};

export const SERVICE_ORDER: ServiceKind[] = [
  'x',
  'bluesky',
  'threads',
  'mastodon',
  'misskey',
];

export const SERVICE_META: Record<
  ServiceKind,
  {
    label: string;
    shortLabel: string;
    origin: string;
    composeUrl: string;
    supportsCustomInstance: boolean;
  }
> = {
  x: {
    label: 'X',
    shortLabel: 'X',
    origin: 'https://x.com',
    composeUrl: 'https://x.com/compose/post',
    supportsCustomInstance: false,
  },
  bluesky: {
    label: 'Bluesky',
    shortLabel: 'BS',
    origin: 'https://bsky.app',
    composeUrl: 'https://bsky.app/intent/compose',
    supportsCustomInstance: false,
  },
  threads: {
    label: 'Threads',
    shortLabel: 'TH',
    origin: 'https://www.threads.com',
    composeUrl: 'https://www.threads.com/intent/post',
    supportsCustomInstance: false,
  },
  mastodon: {
    label: 'Mastodon',
    shortLabel: 'MD',
    origin: 'https://mastodon.social',
    composeUrl: 'https://mastodon.social/publish',
    supportsCustomInstance: true,
  },
  misskey: {
    label: 'Misskey',
    shortLabel: 'MK',
    origin: 'https://misskey.io',
    composeUrl: 'https://misskey.io/share',
    supportsCustomInstance: true,
  },
};

export function getAccountService(
  account?: Pick<AccountProfile, 'service'> | null
): ServiceKind {
  const s = account?.service;
  if (
    s === 'bluesky' ||
    s === 'threads' ||
    s === 'mastodon' ||
    s === 'misskey'
  ) {
    return s;
  }
  return 'x';
}

export function normalizeInstanceOrigin(
  service: ServiceKind,
  rawInstanceUrl?: string
): string {
  const fallback = SERVICE_META[service].origin;
  if (!SERVICE_META[service].supportsCustomInstance || !rawInstanceUrl?.trim()) {
    return fallback;
  }
  const trimmed = rawInstanceUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export const SERVICE_CHAR_LIMITS: Record<ServiceKind, number> = {
  x: 280,
  bluesky: 300,
  threads: 500,
  mastodon: 500,
  misskey: 3000,
};

export function countServiceChars(service: ServiceKind, text: string): number {
  if (service !== 'x') {
    return Array.from(text).length;
  }
  const urlRegex = /https?:\/\/\S+/gi;
  let weight = 0;
  let lastIndex = 0;

  const addWeightedSegment = (segment: string) => {
    for (const ch of segment) {
      const code = ch.codePointAt(0) ?? 0;
      if (
        (code >= 0x0000 && code <= 0x10ff) ||
        (code >= 0x2000 && code <= 0x200d) ||
        (code >= 0x2010 && code <= 0x201f) ||
        (code >= 0x2032 && code <= 0x2037)
      ) {
        weight += 1;
      } else {
        weight += 2;
      }
    }
  };

  for (const match of text.matchAll(urlRegex)) {
    const start = match.index ?? 0;
    addWeightedSegment(text.slice(lastIndex, start));
    weight += 23;
    lastIndex = start + match[0].length;
  }
  addWeightedSegment(text.slice(lastIndex));
  return weight;
}

export function getServiceComposeUrl(
  service: ServiceKind,
  instanceUrl?: string,
  initialText?: string
): string {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const text = initialText?.trim();
  const encoded = text ? encodeURIComponent(text) : '';
  switch (service) {
    case 'x':
      return encoded
        ? `https://x.com/intent/post?text=${encoded}`
        : 'https://x.com/compose/post';
    case 'bluesky':
      return encoded
        ? `https://bsky.app/intent/compose?text=${encoded}`
        : 'https://bsky.app/intent/compose?text=';
    case 'threads':
      return encoded
        ? `https://www.threads.com/intent/post?text=${encoded}`
        : 'https://www.threads.com/intent/post';
    case 'mastodon':
      return encoded ? `${origin}/share?text=${encoded}` : `${origin}/publish`;
    case 'misskey':
      return encoded ? `${origin}/share?text=${encoded}` : `${origin}/share`;
  }
}

export function getServiceSearchUrl(
  service: ServiceKind,
  query: string,
  instanceUrl?: string
): string {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const encoded = encodeURIComponent(query.trim());
  switch (service) {
    case 'x':
      return `https://x.com/search?q=${encoded}&f=live`;
    case 'bluesky':
      return `https://bsky.app/search?q=${encoded}`;
    case 'threads':
      return `https://www.threads.com/search?q=${encoded}&serp_type=default`;
    case 'mastodon':
      return `${origin}/search?q=${encoded}`;
    case 'misskey':
      return `${origin}/search?q=${encoded}`;
  }
}

export function getServiceViewPresets(
  service: ServiceKind,
  instanceUrl?: string
): Record<ColumnViewKind, { label: string; defaultUrl: string }> {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  switch (service) {
    case 'x':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://x.com/home' },
        notifications: { label: '通知', defaultUrl: 'https://x.com/notifications' },
        search: { label: '検索', defaultUrl: 'https://x.com/explore' },
        lists: { label: 'リスト', defaultUrl: 'https://x.com/i/lists' },
        bookmarks: { label: 'ブックマーク', defaultUrl: 'https://x.com/i/bookmarks' },
        messages: { label: 'DM', defaultUrl: 'https://x.com/messages' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://x.com/home' },
      };
    case 'bluesky':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://bsky.app' },
        notifications: { label: '通知', defaultUrl: 'https://bsky.app/notifications' },
        search: { label: '検索', defaultUrl: 'https://bsky.app/search' },
        lists: { label: 'リスト', defaultUrl: 'https://bsky.app/lists' },
        bookmarks: { label: 'フィード', defaultUrl: 'https://bsky.app/feeds' },
        messages: { label: 'チャット', defaultUrl: 'https://bsky.app/messages' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://bsky.app' },
      };
    case 'threads':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/` },
        notifications: { label: 'アクティビティ', defaultUrl: `${origin}/activity` },
        search: { label: '検索', defaultUrl: `${origin}/search` },
        lists: { label: 'フォロー中', defaultUrl: `${origin}/following` },
        bookmarks: { label: '保存済み', defaultUrl: `${origin}/saved` },
        messages: { label: 'アクティビティ', defaultUrl: `${origin}/activity` },
        custom: { label: 'カスタムURL', defaultUrl: `${origin}/` },
      };
    case 'mastodon':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/home` },
        notifications: { label: '通知', defaultUrl: `${origin}/notifications` },
        search: { label: '探索・検索', defaultUrl: `${origin}/explore` },
        lists: { label: 'リスト', defaultUrl: `${origin}/lists` },
        bookmarks: { label: 'ブックマーク', defaultUrl: `${origin}/bookmarks` },
        messages: { label: 'DM', defaultUrl: `${origin}/conversations` },
        custom: { label: 'ローカルTL', defaultUrl: `${origin}/public/local` },
      };
    case 'misskey':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/` },
        notifications: { label: '通知', defaultUrl: `${origin}/my/notifications` },
        search: { label: '見つける', defaultUrl: `${origin}/explore` },
        lists: { label: 'リスト', defaultUrl: `${origin}/my/lists` },
        bookmarks: { label: 'お気に入り', defaultUrl: `${origin}/my/favorites` },
        messages: { label: 'チャンネル', defaultUrl: `${origin}/channels` },
        custom: { label: 'カスタムURL', defaultUrl: `${origin}/` },
      };
  }
}

export const VIEW_PRESETS = getServiceViewPresets('x');
