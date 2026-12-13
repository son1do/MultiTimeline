import type {
  AccentColorId,
  AccountProfile,
  TimelineColumn,
  WorkspaceState,
} from '../../shared/types';
import { VIEW_PRESETS } from '../../shared/types';

const LOCAL_STORAGE_KEY = 'multitimeline.workspace.v1';

export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}_${stamp}${random}`;
}

export function createAccount(params: {
  name: string;
  handle?: string;
  color: AccentColorId;
  defaultReadOnly?: boolean;
  notificationsEnabled?: boolean;
}): AccountProfile {
  const id = createId('acct');
  return {
    id,
    name: params.name.trim() || 'Account',
    handle: params.handle?.trim().replace(/^@/, '') ?? '',
    color: params.color,
    partition: `persist:account-${id}`,
    defaultReadOnly: Boolean(params.defaultReadOnly),
    notificationsEnabled: params.notificationsEnabled ?? true,
    createdAt: Date.now(),
  };
}

export function createColumn(params: {
  account: AccountProfile;
  viewKind: TimelineColumn['viewKind'];
  title?: string;
  url?: string;
  width?: number;
  readOnly?: boolean;
  compactMode?: boolean;
}): TimelineColumn {
  const preset = VIEW_PRESETS[params.viewKind];
  return {
    id: createId('col'),
    accountId: params.account.id,
    title: params.title?.trim() || preset.label,
    viewKind: params.viewKind,
    url: params.url?.trim() || preset.defaultUrl,
    width: params.width ?? 440,
    readOnly: params.readOnly ?? params.account.defaultReadOnly,
    compactMode: params.compactMode ?? true,
    autoRefreshSec: 0,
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

  return {
    version: 1,
    theme: 'dark',
    accounts: [mainAccount, subAccount],
    columns: [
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
    ],
  };
}

export async function loadWorkspaceState(): Promise<WorkspaceState> {
  if (window.desktop) {
    const loaded = await window.desktop.loadWorkspace();
    if (loaded) {
      return loaded;
    }
    return createInitialWorkspace();
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.accounts)) {
        return parsed;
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
