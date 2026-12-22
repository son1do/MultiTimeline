import type {
  AccentColorId,
  AccountProfile,
  NotificationSoundPreset,
  ServiceKind,
  TimelineColumn,
  UrlBookmark,
  WebViewFontPreset,
  WorkspacePreset,
  WorkspaceState,
} from '../../shared/types';
import {
  ACCENT_COLORS,
  clampColumnZoom,
  DEFAULT_NOTIFICATION_PREFERENCES,
  getAccountService,
  getServiceViewPresets,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';

const VALID_FONT_PRESETS = new Set<WebViewFontPreset>([
  'default',
  'yu-gothic',
  'biz-udpgothic',
  'meiryo',
  'system-sans',
]);

const VALID_SOUND_PRESETS = new Set<NotificationSoundPreset>([
  'default',
  'chime',
  'pop',
  'bell',
  'none',
]);

const LOCAL_STORAGE_KEY = 'multitimeline.workspace.v1';

export function createId(prefix: string): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  const random = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}_${stamp}${random}`;
}

export function createAccount(params: {
  name: string;
  handle?: string;
  service?: ServiceKind;
  instanceUrl?: string;
  color: AccentColorId;
  defaultReadOnly?: boolean;
  notificationsEnabled?: boolean;
  dmNotificationsEnabled?: boolean;
}): AccountProfile {
  const id = createId('acct');
  const service = params.service ?? 'x';
  const notificationsEnabled = params.notificationsEnabled ?? true;
  const instanceUrl = SERVICE_META[service].supportsCustomInstance
    ? normalizeInstanceOrigin(service, params.instanceUrl)
    : undefined;
  return {
    id,
    name: params.name.trim() || 'Account',
    handle: params.handle?.trim().replace(/^@/, '') ?? '',
    service,
    ...(instanceUrl ? { instanceUrl } : {}),
    color: params.color,
    partition: `persist:account-${id}`,
    defaultReadOnly: Boolean(params.defaultReadOnly),
    notificationsEnabled,
    dmNotificationsEnabled: params.dmNotificationsEnabled ?? notificationsEnabled,
    createdAt: Date.now(),
  };
}

export function createColumn(params: {
  account: AccountProfile;
  viewKind: TimelineColumn['viewKind'];
  title?: string;
  customLabel?: string;
  url?: string;
  width?: number;
  readOnly?: boolean;
  compactMode?: boolean;
}): TimelineColumn {
  const service = getAccountService(params.account);
  const accountHandleHint =
    params.account.handle?.trim() ||
    (params.account.name.trim().startsWith('@') ? params.account.name.trim() : '');
  const preset = getServiceViewPresets(
    service,
    params.account.instanceUrl,
    accountHandleHint
  )[params.viewKind];
  const trimmedLabel = params.customLabel?.trim().slice(0, 40) || undefined;
  return {
    id: createId('col'),
    accountId: params.account.id,
    title: params.title?.trim() || preset.label,
    ...(trimmedLabel ? { customLabel: trimmedLabel } : {}),
    viewKind: params.viewKind,
    url: params.url?.trim() || preset.defaultUrl,
    width: params.width ?? 440,
    readOnly: params.readOnly ?? params.account.defaultReadOnly,
    compactMode: params.compactMode ?? true,
    autoRefreshSec: 0,
  };
}

export function createPreset(
  name: string,
  columns: TimelineColumn[] = [],
  hiddenAccountIds: string[] = []
): WorkspacePreset {
  return {
    id: createId('preset'),
    name: name.trim() || 'プリセット',
    columns: columns.map((col) => ({ ...col, id: createId('col') })),
    hiddenAccountIds: [...hiddenAccountIds],
  };
}

export function normalizeWorkspaceState(state: WorkspaceState): WorkspaceState {
  const accounts = (Array.isArray(state.accounts) ? state.accounts : []).map(
    (account) => ({
      ...account,
      color:
        account?.color && account.color in ACCENT_COLORS
          ? account.color
          : ('cobalt' as AccentColorId),
    })
  );
  const validAccountIds = new Set(accounts.map((account) => account.id));

  const filterColumns = (cols: unknown): TimelineColumn[] =>
    Array.isArray(cols)
      ? (cols as TimelineColumn[])
          .filter((col) => validAccountIds.has(col.accountId))
          .map((col) => {
            const rawWidth =
              typeof col.width === 'number' && Number.isFinite(col.width)
                ? col.width
                : 460;
            const trimmedLabel =
              typeof col.customLabel === 'string'
                ? col.customLabel.trim().slice(0, 40) || undefined
                : undefined;
            return {
              ...col,
              customLabel: trimmedLabel,
              width: Math.min(760, Math.max(320, Math.round(rawWidth))),
              zoomFactor: clampColumnZoom(col.zoomFactor),
            };
          })
      : [];

  const filterHiddenIds = (ids: unknown): string[] =>
    Array.isArray(ids)
      ? (ids as string[]).filter((id) => validAccountIds.has(id))
      : [];

  const presets =
    Array.isArray(state.presets) && state.presets.length > 0
      ? state.presets.map((preset) => ({
          ...preset,
          columns: filterColumns(preset.columns),
          hiddenAccountIds: filterHiddenIds(preset.hiddenAccountIds),
        }))
      : [
          {
            id: 'preset_default',
            name: 'デフォルト',
            columns: filterColumns(state.columns),
            hiddenAccountIds: [],
          },
        ];

  const activePreset =
    presets.find((p) => p.id === state.activePresetId) ?? presets[0];

  const urlBookmarks: UrlBookmark[] = Array.isArray(state.urlBookmarks)
    ? state.urlBookmarks
        .filter(
          (item): item is UrlBookmark =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.url === 'string' &&
            item.url.trim().length > 0
        )
        .map((item) => ({
          id: item.id,
          label:
            typeof item.label === 'string' && item.label.trim()
              ? item.label.trim().slice(0, 40)
              : item.url.trim().slice(0, 40),
          url: item.url.trim(),
          ...(item.service && item.service in SERVICE_META
            ? { service: item.service }
            : {}),
          createdAt:
            typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
              ? item.createdAt
              : Date.now(),
        }))
    : [];

  const webviewFontPreset: WebViewFontPreset =
    typeof state.webviewFontPreset === 'string' &&
    VALID_FONT_PRESETS.has(state.webviewFontPreset as WebViewFontPreset)
      ? (state.webviewFontPreset as WebViewFontPreset)
      : 'default';

  const dndUntil =
    state.dndUntil === -1 ||
    (typeof state.dndUntil === 'number' &&
      Number.isFinite(state.dndUntil) &&
      state.dndUntil > 0)
      ? state.dndUntil
      : null;

  const rawNotifPrefs = state.notificationPreferences;
  const soundPreset: NotificationSoundPreset =
    rawNotifPrefs &&
    typeof rawNotifPrefs.soundPreset === 'string' &&
    VALID_SOUND_PRESETS.has(rawNotifPrefs.soundPreset as NotificationSoundPreset)
      ? (rawNotifPrefs.soundPreset as NotificationSoundPreset)
      : 'default';
  const alertSoundPreset: NotificationSoundPreset =
    rawNotifPrefs &&
    typeof rawNotifPrefs.alertSoundPreset === 'string' &&
    VALID_SOUND_PRESETS.has(rawNotifPrefs.alertSoundPreset as NotificationSoundPreset)
      ? (rawNotifPrefs.alertSoundPreset as NotificationSoundPreset)
      : 'chime';
  const notificationPreferences = rawNotifPrefs
    ? {
        categories: {
          ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
          ...(rawNotifPrefs.categories ?? {}),
        },
        silentNotifications: Boolean(rawNotifPrefs.silentNotifications),
        silentDm: Boolean(rawNotifPrefs.silentDm),
        soundPreset,
        alertSoundPreset,
      }
    : undefined;

  const readLaterItems = Array.isArray(state.readLaterItems)
    ? state.readLaterItems
        .filter(
          (item): item is NonNullable<WorkspaceState['readLaterItems']>[number] =>
            Boolean(item && typeof item.url === 'string' && item.url.trim())
        )
        .map((item) => {
          const service =
            typeof item.service === 'string' &&
            Object.prototype.hasOwnProperty.call(SERVICE_META, item.service)
              ? (item.service as ServiceKind)
              : null;
          return {
            id: typeof item.id === 'string' && item.id ? item.id : createId('rl'),
            url: item.url.trim(),
            title:
              typeof item.title === 'string' && item.title.trim()
                ? item.title.trim()
                : item.url.trim(),
            ...(typeof item.snippet === 'string' && item.snippet
              ? { snippet: item.snippet }
              : {}),
            ...(typeof item.note === 'string' && item.note ? { note: item.note } : {}),
            service,
            savedAt:
              typeof item.savedAt === 'number' && Number.isFinite(item.savedAt)
                ? item.savedAt
                : Date.now(),
          };
        })
        .slice(0, 200)
    : undefined;

  return {
    ...state,
    webviewFontPreset,
    alwaysOnTop: Boolean(state.alwaysOnTop),
    dndUntil,
    ...(notificationPreferences ? { notificationPreferences } : {}),
    ...(readLaterItems ? { readLaterItems } : { readLaterItems: [] }),
    accounts,
    presets,
    activePresetId: activePreset.id,
    columns: activePreset.columns,
    urlBookmarks,
  };
}

export function createInitialWorkspace(): WorkspaceState {
  const mainAccount = createAccount({
    name: 'メイン',
    handle: '',
    color: 'cobalt',
    defaultReadOnly: false,
  });
  const subAccount = createAccount({
    name: 'サブ・情報収集',
    handle: '',
    color: 'amber',
    defaultReadOnly: true,
  });

  const initialColumns = [
    createColumn({
      account: mainAccount,
      viewKind: 'home',
      width: 460,
      readOnly: false,
      compactMode: true,
    }),
    createColumn({
      account: subAccount,
      viewKind: 'home',
      width: 460,
      readOnly: true,
      compactMode: true,
    }),
  ];

  const defaultPreset: WorkspacePreset = {
    id: 'preset_default',
    name: 'デフォルト',
    columns: initialColumns,
  };

  return {
    version: 1,
    theme: 'dark',
    accounts: [mainAccount, subAccount],
    columns: initialColumns,
    presets: [defaultPreset],
    activePresetId: defaultPreset.id,
  };
}

export async function loadWorkspaceState(): Promise<WorkspaceState> {
  if (window.desktop) {
    const loaded = await window.desktop.loadWorkspace();
    if (loaded) {
      return normalizeWorkspaceState(loaded);
    }
    return createInitialWorkspace();
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.accounts)) {
        return normalizeWorkspaceState(parsed);
      }
    }
  } catch {
    // Fallback to default workspace
  }
  return createInitialWorkspace();
}

export async function saveWorkspaceState(state: WorkspaceState): Promise<void> {
  if (window.desktop) {
    await window.desktop.saveWorkspace(state);
    return;
  }
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in browser preview
  }
}
