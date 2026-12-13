export type AccentColorId = 'cobalt' | 'amber' | 'sage' | 'coral' | 'slate' | 'plum';

export type ServiceKind = 'x' | 'bluesky';

export type ColumnViewKind =
  | 'home'
  | 'notifications'
  | 'search'
  | 'lists'
  | 'bookmarks'
  | 'messages'
  | 'custom';

export type AutoRefreshInterval = 0 | 60 | 180 | 300 | 600;

export type ThemeMode = 'dark' | 'light' | 'system';

export interface AccountProfile {
  id: string;
  name: string;
  handle: string;
  service?: ServiceKind;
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

export interface DesktopNotificationPayload {
  title: string;
  body: string;
}

export type AppShortcutAction =
  | { type: 'reload-all' }
  | { type: 'scroll-all-top' }
  | { type: 'add-column' }
  | { type: 'toggle-active-readonly' }
  | { type: 'open-quick-post' }
  | { type: 'open-shortcuts-help' }
  | { type: 'focus-column'; index: number };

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
  minimizeToTray?: boolean;
  mutedKeywords?: string[];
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
  openExternal: (url: string) => Promise<void>;
  showNotification: (payload: DesktopNotificationPayload) => Promise<void>;
  openQuickPost: (params: {
    partition: string;
    accountName: string;
    service: ServiceKind;
  }) => Promise<void>;
  setMinimizeToTray: (enabled: boolean) => Promise<void>;
  setTrayUnreadBadge: (hasUnread: boolean, count?: number) => Promise<void>;
  getAutoStart: () => Promise<boolean>;
  setAutoStart: (enabled: boolean) => Promise<boolean>;
  onAppShortcut: (listener: (action: AppShortcutAction) => void) => () => void;
  onSystemResume: (listener: () => void) => () => void;
  onMinimizeToTrayChanged: (listener: (enabled: boolean) => void) => () => void;
  onOpenUrlInAccount: (listener: (payload: OpenUrlInAccountPayload) => void) => () => void;
  getPlatform: () => string;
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

export const SERVICE_META: Record<
  ServiceKind,
  { label: string; shortLabel: string; origin: string; composeUrl: string }
> = {
  x: {
    label: 'X',
    shortLabel: 'X',
    origin: 'https://x.com',
    composeUrl: 'https://x.com/compose/post',
  },
  bluesky: {
    label: 'Bluesky',
    shortLabel: 'BS',
    origin: 'https://bsky.app',
    composeUrl: 'https://bsky.app/intent/compose',
  },
};

export function getAccountService(account?: Pick<AccountProfile, 'service'> | null): ServiceKind {
  return account?.service === 'bluesky' ? 'bluesky' : 'x';
}

export const VIEW_PRESETS_BY_SERVICE: Record<
  ServiceKind,
  Record<ColumnViewKind, { label: string; defaultUrl: string }>
> = {
  x: {
    home: { label: 'ホーム', defaultUrl: 'https://x.com/home' },
    notifications: { label: '通知', defaultUrl: 'https://x.com/notifications' },
    search: { label: '検索', defaultUrl: 'https://x.com/explore' },
    lists: { label: 'リスト', defaultUrl: 'https://x.com/i/lists' },
    bookmarks: { label: 'ブックマーク', defaultUrl: 'https://x.com/i/bookmarks' },
    messages: { label: 'DM', defaultUrl: 'https://x.com/messages' },
    custom: { label: 'カスタムURL', defaultUrl: 'https://x.com/home' },
  },
  bluesky: {
    home: { label: 'ホーム', defaultUrl: 'https://bsky.app' },
    notifications: { label: '通知', defaultUrl: 'https://bsky.app/notifications' },
    search: { label: '検索', defaultUrl: 'https://bsky.app/search' },
    lists: { label: 'リスト', defaultUrl: 'https://bsky.app/lists' },
    bookmarks: { label: 'フィード', defaultUrl: 'https://bsky.app/feeds' },
    messages: { label: 'チャット', defaultUrl: 'https://bsky.app/messages' },
    custom: { label: 'カスタムURL', defaultUrl: 'https://bsky.app' },
  },
};

export const VIEW_PRESETS = VIEW_PRESETS_BY_SERVICE.x;
