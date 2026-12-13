import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PenSquare, Plus, Search, Users, WifiOff } from 'lucide-react';
import type {
  AccentColorId,
  AccountProfile,
  AppShortcutAction,
  AppUpdateInfo,
  ColumnViewKind,
  NotificationCategory,
  NotificationFeedItem,
  NotificationHistoryEntry,
  NotificationPreferences,
  ResolvedTheme,
  ServiceKind,
  ThemeMode,
  TimelineColumn,
  UnreadCounts,
  WorkspaceState,
} from '../shared/types';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  getAccountService,
  getServiceComposeUrl,
  getServiceSearchUrl,
  normalizeInstanceOrigin,
  SERVICE_META,
  THEME_META,
} from '../shared/types';

const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  reply: '返信・メンション',
  like: 'いいね',
  repost: 'リポスト',
  follow: 'フォロー',
  other: '新着通知',
};
import {
  createAccount,
  createColumn,
  createPreset,
  loadWorkspaceState,
  normalizeWorkspaceState,
  saveWorkspaceState,
} from './lib/workspaceStorage';
import { TopBar } from './components/TopBar';
import { TimelineColumnView } from './components/TimelineColumnView';
import { AddColumnDialog } from './components/AddColumnDialog';
import { AccountManagerDialog } from './components/AccountManagerDialog';
import { PresetManagerDialog } from './components/PresetManagerDialog';
import { QuickPostDialog } from './components/QuickPostDialog';
import { CrossSearchDialog } from './components/CrossSearchDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { NotificationHistoryDrawer } from './components/NotificationHistoryDrawer';

const NOTIFICATION_HISTORY_STORAGE_KEY = 'multitimeline:notification-history:v1';
const MAX_NOTIFICATION_HISTORY = 100;

function loadInitialNotificationHistory(): NotificationHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is NotificationHistoryEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.accountId === 'string' &&
          typeof item.body === 'string' &&
          typeof item.timestamp === 'number'
      )
      .slice(0, MAX_NOTIFICATION_HISTORY);
  } catch {
    return [];
  }
}

function withUpdatedColumns(
  prev: WorkspaceState,
  nextColumns: TimelineColumn[]
): WorkspaceState {
  const presets = prev.presets ?? [];
  const activeId = prev.activePresetId;
  return {
    ...prev,
    columns: nextColumns,
    presets: presets.map((preset) =>
      preset.id === activeId ? { ...preset, columns: nextColumns } : preset
    ),
  };
}

function withUpdatedHiddenAccounts(
  prev: WorkspaceState,
  nextHiddenIds: string[]
): WorkspaceState {
  const presets = prev.presets ?? [];
  const activeId = prev.activePresetId;
  return {
    ...prev,
    presets: presets.map((preset) =>
      preset.id === activeId ? { ...preset, hiddenAccountIds: nextHiddenIds } : preset
    ),
  };
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [accountManagerOpen, setAccountManagerOpen] = useState(false);
  const [presetManagerOpen, setPresetManagerOpen] = useState(false);
  const [quickPostOpen, setQuickPostOpen] = useState(false);
  const [crossSearchOpen, setCrossSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notificationHistoryOpen, setNotificationHistoryOpen] = useState(false);
  const [notificationHistory, setNotificationHistory] = useState<
    NotificationHistoryEntry[]
  >(() => loadInitialNotificationHistory());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('dark');
  const [toastState, setToastState] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const [onlineRecoverSignal, setOnlineRecoverSignal] = useState(0);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [reloadSignal, setReloadSignal] = useState(0);
  const [safeReloadSignal, setSafeReloadSignal] = useState(0);
  const [reloadSignalByAccount, setReloadSignalByAccount] = useState<
    Record<string, number>
  >({});
  const [scrollTopSignal, setScrollTopSignal] = useState(0);
  const [findSignalByColumn, setFindSignalByColumn] = useState<Record<string, number>>(
    {}
  );
  const [isAnyResizing, setIsAnyResizing] = useState(false);
  const [activeColumnId, setActiveColumnId] = useState<string | null>(null);
  const [highlightedColumnId, setHighlightedColumnId] = useState<string | null>(null);
  const [removingColumnIds, setRemovingColumnIds] = useState<string[]>([]);
  const [scrollFade, setScrollFade] = useState({ left: false, right: false });
  const [draggingColumnId, setDraggingColumnId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    columnId: string;
    edge: 'left' | 'right';
  } | null>(null);
  const [columnUnreadMap, setColumnUnreadMap] = useState<
    Record<string, { accountId: string; counts: UnreadCounts }>
  >({});

  const deckStageRef = useRef<HTMLElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      action?: { label: string; onClick: () => void }
    ) => {
      setToastState({
        message,
        actionLabel: action?.label,
        onAction: action?.onClick,
      });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(
        () => {
          toastTimerRef.current = null;
          setToastState(null);
        },
        action ? 4500 : 1800
      );
    },
    []
  );
  const latestWorkspaceRef = useRef<WorkspaceState | null>(null);
  const hasPendingSaveRef = useRef(false);
  const prevUnreadByAccountRef = useRef<Record<string, UnreadCounts>>({});
  const lastNotifiedAtRef = useRef<Record<string, number>>({});
  const rawColumnUnreadRef = useRef<
    Record<string, { accountId: string; counts: UnreadCounts }>
  >({});
  const staleBaselineRef = useRef<Record<string, UnreadCounts>>({});
  const detailNotifColumnsRef = useRef<Record<string, string>>({});
  const seenNotifIdsByAccountRef = useRef<Record<string, Set<string>>>({});

  useEffect(() => {
    let active = true;
    void loadWorkspaceState().then((loaded) => {
      if (active) {
        setWorkspace(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.platform = window.desktop?.getPlatform() ?? 'web';
  }, []);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const applyResolvedTheme = () => {
      const resolved: ResolvedTheme =
        workspace.theme === 'system'
          ? mediaQuery.matches
            ? 'light'
            : 'dark'
          : workspace.theme;
      document.documentElement.dataset.theme = resolved;
      setResolvedTheme(resolved);
      if (window.desktop) {
        void window.desktop
          .setWindowThemeOverlay(resolved, workspace.theme)
          .catch(() => {});
      }
    };

    applyResolvedTheme();
    if (workspace.theme === 'system') {
      mediaQuery.addEventListener('change', applyResolvedTheme);
    }
    return () => {
      mediaQuery.removeEventListener('change', applyResolvedTheme);
    };
  }, [workspace?.theme]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    latestWorkspaceRef.current = workspace;
    hasPendingSaveRef.current = true;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      hasPendingSaveRef.current = false;
      void saveWorkspaceState(workspace);
    }, 250);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace]);

  useEffect(() => {
    const flushWorkspaceSave = () => {
      if (!hasPendingSaveRef.current || !latestWorkspaceRef.current) {
        return;
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      hasPendingSaveRef.current = false;
      void saveWorkspaceState(latestWorkspaceRef.current);
    };

    window.addEventListener('beforeunload', flushWorkspaceSave);
    const unsubscribeResume = window.desktop?.onSystemResume(() => {
      setSafeReloadSignal((n) => n + 1);
    });
    const unsubscribeTray = window.desktop?.onMinimizeToTrayChanged((enabled) => {
      setWorkspace((prev) => (prev ? { ...prev, minimizeToTray: enabled } : prev));
    });
    const unsubscribeOpenInAccount = window.desktop?.onOpenUrlInAccount(
      ({ accountId, url }) => {
        let createdColumnId: string | null = null;
        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const targetAccount = prev.accounts.find((a) => a.id === accountId);
          if (!targetAccount) {
            return prev;
          }
          const nextColumn = createColumn({
            account: targetAccount,
            viewKind: 'custom',
            url,
            width: 440,
            readOnly: targetAccount.defaultReadOnly,
            compactMode: true,
          });
          createdColumnId = nextColumn.id;

          const activePreset = (prev.presets ?? []).find(
            (p) => p.id === prev.activePresetId
          );
          const currentHidden = activePreset?.hiddenAccountIds ?? [];
          const nextWithColumns = withUpdatedColumns(prev, [
            ...prev.columns,
            nextColumn,
          ]);
          return currentHidden.includes(accountId)
            ? withUpdatedHiddenAccounts(
                nextWithColumns,
                currentHidden.filter((id) => id !== accountId)
              )
            : nextWithColumns;
        });

        window.requestAnimationFrame(() => {
          if (!createdColumnId) {
            return;
          }
          setActiveColumnId(createdColumnId);
          const el = document.querySelector(`[data-column-id="${createdColumnId}"]`);
          el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
        });
      }
    );
    return () => {
      window.removeEventListener('beforeunload', flushWorkspaceSave);
      unsubscribeResume?.();
      unsubscribeTray?.();
      unsubscribeOpenInAccount?.();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const accountMap = useMemo(() => {
    const map = new Map<string, AccountProfile>();
    if (workspace) {
      for (const account of workspace.accounts) {
        map.set(account.id, account);
      }
    }
    return map;
  }, [workspace]);

  const columnCountByAccount = useMemo(() => {
    const counts: Record<string, number> = {};
    if (workspace) {
      for (const col of workspace.columns) {
        counts[col.accountId] = (counts[col.accountId] ?? 0) + 1;
      }
    }
    return counts;
  }, [workspace]);

  const hiddenAccountIds = useMemo(() => {
    if (!workspace) {
      return [];
    }
    const active = (workspace.presets ?? []).find((p) => p.id === workspace.activePresetId);
    return active?.hiddenAccountIds ?? [];
  }, [workspace]);

  const visibleColumns = useMemo(() => {
    if (!workspace) {
      return [];
    }
    if (hiddenAccountIds.length === 0) {
      return workspace.columns;
    }
    return workspace.columns.filter((col) => !hiddenAccountIds.includes(col.accountId));
  }, [workspace, hiddenAccountIds]);

  const unreadByAccount = useMemo(() => {
    const aggregated: Record<string, UnreadCounts> = {};
    for (const entry of Object.values(columnUnreadMap)) {
      const current = aggregated[entry.accountId] ?? { notifications: 0, dm: 0 };
      aggregated[entry.accountId] = {
        notifications: Math.max(current.notifications, entry.counts.notifications),
        dm: Math.max(current.dm, entry.counts.dm),
      };
    }
    return aggregated;
  }, [columnUnreadMap]);

  const notificationPreferences = useMemo<NotificationPreferences>(() => {
    const raw = workspace?.notificationPreferences;
    if (!raw) {
      return DEFAULT_NOTIFICATION_PREFERENCES;
    }
    return {
      categories: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
        ...(raw.categories ?? {}),
      },
      silentNotifications: Boolean(raw.silentNotifications),
      silentDm: Boolean(raw.silentDm),
    };
  }, [workspace?.notificationPreferences]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    const now = Date.now();
    const detailActiveAccountIds = new Set(Object.values(detailNotifColumnsRef.current));
    for (const account of workspace.accounts) {
      const current = unreadByAccount[account.id];
      if (!current) {
        continue;
      }

      const prev = prevUnreadByAccountRef.current[account.id];
      prevUnreadByAccountRef.current[account.id] = current;

      if (!prev) {
        continue;
      }

      const notifEnabled =
        account.notificationsEnabled !== false &&
        !detailActiveAccountIds.has(account.id);
      const dmEnabled =
        (account.dmNotificationsEnabled ?? account.notificationsEnabled) !== false;

      const notifIncreased = notifEnabled && current.notifications > prev.notifications;
      const dmIncreased = dmEnabled && current.dm > prev.dm;
      if (!notifIncreased && !dmIncreased) {
        continue;
      }

      const lastNotified = lastNotifiedAtRef.current[account.id] ?? 0;
      if (now - lastNotified < 5000) {
        continue;
      }
      lastNotifiedAtRef.current[account.id] = now;

      let title = `[${account.name}] 新着通知`;
      let body = `未読通知が ${current.notifications} 件あります`;
      let silent = notificationPreferences.silentNotifications;
      if (notifIncreased && dmIncreased) {
        title = `[${account.name}] 新着通知・DM`;
        body = `未読通知 ${current.notifications} 件 / 未読DM ${current.dm} 件`;
        silent =
          notificationPreferences.silentNotifications &&
          notificationPreferences.silentDm;
      } else if (dmIncreased) {
        title = `[${account.name}] 新着DM`;
        body = `未読DMが ${current.dm} 件あります`;
        silent = notificationPreferences.silentDm;
      }

      if (window.desktop) {
        void window.desktop.showNotification({ title, body, silent }).catch(() => {});
      }

      const historyBatch: NotificationHistoryEntry[] = [];
      const service = getAccountService(account);
      if (notifIncreased) {
        historyBatch.push({
          id: `nh-${now}-${account.id}-notif-${Math.random().toString(36).slice(2, 7)}`,
          accountId: account.id,
          accountName: account.name,
          accountColor: account.color,
          service,
          kind: 'notifications',
          title: `[${account.name}] 新着通知`,
          body: `未読通知が ${current.notifications} 件あります`,
          timestamp: now,
          read: false,
        });
      }
      if (dmIncreased) {
        historyBatch.push({
          id: `nh-${now}-${account.id}-dm-${Math.random().toString(36).slice(2, 7)}`,
          accountId: account.id,
          accountName: account.name,
          accountColor: account.color,
          service,
          kind: 'dm',
          title: `[${account.name}] 新着DM`,
          body: `未読DMが ${current.dm} 件あります`,
          timestamp: now,
          read: false,
        });
      }
      if (historyBatch.length > 0) {
        setNotificationHistory((prevList) =>
          [...historyBatch, ...prevList].slice(0, MAX_NOTIFICATION_HISTORY)
        );
      }
    }
  }, [workspace, unreadByAccount, notificationPreferences]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        NOTIFICATION_HISTORY_STORAGE_KEY,
        JSON.stringify(notificationHistory.slice(0, MAX_NOTIFICATION_HISTORY))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [notificationHistory]);

  useEffect(() => {
    if (!window.desktop) {
      return;
    }
    let totalUnread = 0;
    for (const counts of Object.values(unreadByAccount)) {
      totalUnread += counts.notifications + counts.dm;
    }
    void window.desktop.setTrayUnreadBadge(totalUnread > 0, totalUnread).catch(() => {});
  }, [unreadByAccount]);

  const handleReportUnreadCounts = useCallback(
    (columnId: string, accountId: string, rawCounts: UnreadCounts) => {
      rawColumnUnreadRef.current[columnId] = { accountId, counts: rawCounts };

      const baseline = staleBaselineRef.current[columnId] ?? { notifications: 0, dm: 0 };
      let nextNotifBaseline = baseline.notifications;
      let effectiveNotifications = rawCounts.notifications;
      if (nextNotifBaseline > 0) {
        if (rawCounts.notifications <= nextNotifBaseline) {
          nextNotifBaseline = rawCounts.notifications;
          effectiveNotifications = 0;
        } else {
          effectiveNotifications = rawCounts.notifications - nextNotifBaseline;
          nextNotifBaseline = 0;
        }
      }

      let nextDmBaseline = baseline.dm;
      let effectiveDm = rawCounts.dm;
      if (nextDmBaseline > 0) {
        if (rawCounts.dm <= nextDmBaseline) {
          nextDmBaseline = rawCounts.dm;
          effectiveDm = 0;
        } else {
          effectiveDm = rawCounts.dm - nextDmBaseline;
          nextDmBaseline = 0;
        }
      }

      if (nextNotifBaseline === 0 && nextDmBaseline === 0) {
        delete staleBaselineRef.current[columnId];
      } else {
        staleBaselineRef.current[columnId] = {
          notifications: nextNotifBaseline,
          dm: nextDmBaseline,
        };
      }

      const effectiveCounts: UnreadCounts = {
        notifications: effectiveNotifications,
        dm: effectiveDm,
      };

      setColumnUnreadMap((prev) => {
        const existing = prev[columnId];
        if (
          existing &&
          existing.accountId === accountId &&
          existing.counts.notifications === effectiveCounts.notifications &&
          existing.counts.dm === effectiveCounts.dm
        ) {
          return prev;
        }
        return {
          ...prev,
          [columnId]: { accountId, counts: effectiveCounts },
        };
      });
    },
    []
  );

  const handleReportNotificationItems = useCallback(
    (
      columnId: string,
      accountId: string,
      items: NotificationFeedItem[] | null
    ) => {
      if (items === null) {
        delete detailNotifColumnsRef.current[columnId];
        return;
      }

      detailNotifColumnsRef.current[columnId] = accountId;

      const existingSet = seenNotifIdsByAccountRef.current[accountId];
      if (!existingSet) {
        seenNotifIdsByAccountRef.current[accountId] = new Set(
          items.map((item) => item.id)
        );
        return;
      }

      const freshItems: NotificationFeedItem[] = [];
      for (const item of items) {
        if (!existingSet.has(item.id)) {
          existingSet.add(item.id);
          freshItems.push(item);
        }
      }

      if (existingSet.size > 160) {
        const trimmed = Array.from(existingSet).slice(-100);
        seenNotifIdsByAccountRef.current[accountId] = new Set(trimmed);
      }

      if (freshItems.length === 0) {
        return;
      }

      const currentWorkspace = latestWorkspaceRef.current;
      const account = currentWorkspace?.accounts.find((a) => a.id === accountId);
      if (!account || account.notificationsEnabled === false) {
        return;
      }

      const prefs: NotificationPreferences = {
        categories: {
          ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
          ...(currentWorkspace?.notificationPreferences?.categories ?? {}),
        },
        silentNotifications: Boolean(
          currentWorkspace?.notificationPreferences?.silentNotifications
        ),
        silentDm: Boolean(currentWorkspace?.notificationPreferences?.silentDm),
      };

      const anyCategoryEnabled = Object.values(prefs.categories).some(Boolean);
      const matched = freshItems.filter((item) => {
        if (item.category === 'other') {
          return anyCategoryEnabled;
        }
        return prefs.categories[item.category];
      });

      if (matched.length === 0) {
        return;
      }

      const now = Date.now();
      const lastNotified = lastNotifiedAtRef.current[accountId] ?? 0;
      if (now - lastNotified < 4000) {
        return;
      }
      lastNotifiedAtRef.current[accountId] = now;

      const first = matched[0];
      const categoryLabel = NOTIFICATION_CATEGORY_LABELS[first.category];
      const title =
        matched.length === 1
          ? `[${account.name}] ${categoryLabel}`
          : `[${account.name}] ${categoryLabel} ほか ${matched.length} 件`;
      const body = first.summary;

      if (window.desktop) {
        void window.desktop
          .showNotification({
            title,
            body,
            silent: prefs.silentNotifications,
          })
          .catch(() => {});
      }

      const service = getAccountService(account);
      const historyItems: NotificationHistoryEntry[] = matched.map((item, idx) => ({
        id: `nh-${now}-${account.id}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        accountId: account.id,
        accountName: account.name,
        accountColor: account.color,
        service,
        kind: 'notifications',
        category: item.category,
        title: `[${account.name}] ${NOTIFICATION_CATEGORY_LABELS[item.category]}`,
        body: item.summary,
        timestamp: now,
        read: false,
      }));
      setNotificationHistory((prevList) =>
        [...historyItems, ...prevList].slice(0, MAX_NOTIFICATION_HISTORY)
      );
    },
    []
  );

  const handleMarkAccountRead = useCallback(
    (accountId: string, kind: 'notifications' | 'dm') => {
      for (const [colId, entry] of Object.entries(rawColumnUnreadRef.current)) {
        if (entry.accountId !== accountId) {
          continue;
        }
        const currentBaseline = staleBaselineRef.current[colId] ?? {
          notifications: 0,
          dm: 0,
        };
        staleBaselineRef.current[colId] = {
          notifications:
            kind === 'notifications'
              ? entry.counts.notifications
              : currentBaseline.notifications,
          dm: kind === 'dm' ? entry.counts.dm : currentBaseline.dm,
        };
      }

      const prevAccountUnread = prevUnreadByAccountRef.current[accountId];
      if (prevAccountUnread) {
        prevUnreadByAccountRef.current[accountId] = {
          notifications: kind === 'notifications' ? 0 : prevAccountUnread.notifications,
          dm: kind === 'dm' ? 0 : prevAccountUnread.dm,
        };
      }

      setColumnUnreadMap((prev) => {
        let changed = false;
        const next: Record<string, { accountId: string; counts: UnreadCounts }> = {};
        for (const [colId, entry] of Object.entries(prev)) {
          if (entry.accountId === accountId) {
            const updated: UnreadCounts = {
              notifications: kind === 'notifications' ? 0 : entry.counts.notifications,
              dm: kind === 'dm' ? 0 : entry.counts.dm,
            };
            if (
              updated.notifications !== entry.counts.notifications ||
              updated.dm !== entry.counts.dm
            ) {
              changed = true;
            }
            next[colId] = { accountId, counts: updated };
          } else {
            next[colId] = entry;
          }
        }
        return changed ? next : prev;
      });

      setNotificationHistory((prevList) => {
        let changed = false;
        const nextList = prevList.map((entry) => {
          if (!entry.read && entry.accountId === accountId && entry.kind === kind) {
            changed = true;
            return { ...entry, read: true };
          }
          return entry;
        });
        return changed ? nextList : prevList;
      });
    },
    []
  );

  const executeShortcut = useCallback(
    (action: AppShortcutAction) => {
      if (action.type === 'open-shortcuts-help') {
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (action.type === 'toggle-notification-history') {
        setNotificationHistoryOpen((prev) => !prev);
        return;
      }

      if (
        addColumnOpen ||
        accountManagerOpen ||
        presetManagerOpen ||
        quickPostOpen ||
        crossSearchOpen ||
        settingsOpen ||
        shortcutsOpen ||
        notificationHistoryOpen
      ) {
        return;
      }

      switch (action.type) {
        case 'reload-all':
          setReloadSignal((n) => n + 1);
          showToast('全カラムを再読み込みしました');
          break;
        case 'add-column':
          if (workspace && workspace.accounts.length > 0) {
            setAddColumnOpen(true);
          }
          break;
        case 'open-quick-post':
          if (workspace && workspace.accounts.length > 0) {
            setQuickPostOpen(true);
          }
          break;
        case 'open-cross-search':
          if (workspace && workspace.accounts.length > 0) {
            setCrossSearchOpen(true);
          }
          break;
        case 'find-in-column': {
          const targetCol =
            visibleColumns.find((c) => c.id === activeColumnId) ?? visibleColumns[0];
          if (targetCol) {
            setActiveColumnId(targetCol.id);
            setFindSignalByColumn((prev) => ({
              ...prev,
              [targetCol.id]: (prev[targetCol.id] ?? 0) + 1,
            }));
          }
          break;
        }
        case 'scroll-all-top':
          setScrollTopSignal((n) => n + 1);
          showToast('全カラムを先頭へ戻しました');
          break;
        case 'toggle-active-readonly': {
          const targetCol =
            visibleColumns.find((c) => c.id === activeColumnId) ?? visibleColumns[0];
          if (targetCol) {
            setActiveColumnId(targetCol.id);
            setWorkspace((prev) =>
              prev
                ? withUpdatedColumns(
                    prev,
                    prev.columns.map((col) =>
                      col.id === targetCol.id
                        ? { ...col, readOnly: !col.readOnly }
                        : col
                    )
                  )
                : prev
            );
          }
          break;
        }
        case 'focus-column': {
          const targetCol = visibleColumns[action.index];
          if (targetCol) {
            setActiveColumnId(targetCol.id);
            const el = document.querySelector(`[data-column-id="${targetCol.id}"]`);
            el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
          }
          break;
        }
      }
    },
    [
      workspace,
      visibleColumns,
      activeColumnId,
      addColumnOpen,
      accountManagerOpen,
      presetManagerOpen,
      quickPostOpen,
      crossSearchOpen,
      settingsOpen,
      shortcutsOpen,
      notificationHistoryOpen,
    ]
  );

  const updateScrollFade = useCallback(() => {
    const stage = deckStageRef.current;
    if (!stage) {
      return;
    }
    const left = stage.scrollLeft > 4;
    const right = stage.scrollLeft + stage.clientWidth < stage.scrollWidth - 4;
    setScrollFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  useEffect(() => {
    const stage = deckStageRef.current;
    if (!stage) {
      return;
    }
    updateScrollFade();
    const observer = new ResizeObserver(() => {
      updateScrollFade();
    });
    observer.observe(stage);
    stage.addEventListener('scroll', updateScrollFade, { passive: true });
    return () => {
      observer.disconnect();
      stage.removeEventListener('scroll', updateScrollFade);
    };
  }, [updateScrollFade, workspace, hiddenAccountIds]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (!event.shiftKey && key === 'r') {
        event.preventDefault();
        executeShortcut({ type: 'reload-all' });
        return;
      }

      if (!event.shiftKey && key === 'n') {
        event.preventDefault();
        executeShortcut({ type: 'add-column' });
        return;
      }

      if (event.shiftKey && key === 'n') {
        event.preventDefault();
        executeShortcut({ type: 'toggle-notification-history' });
        return;
      }

      if (event.shiftKey && key === 't') {
        event.preventDefault();
        executeShortcut({ type: 'scroll-all-top' });
        return;
      }

      if (event.shiftKey && key === 'l') {
        event.preventDefault();
        executeShortcut({ type: 'toggle-active-readonly' });
        return;
      }

      if (event.shiftKey && key === 'p') {
        event.preventDefault();
        executeShortcut({ type: 'open-quick-post' });
        return;
      }

      if (!event.shiftKey && key === 'k') {
        event.preventDefault();
        executeShortcut({ type: 'open-cross-search' });
        return;
      }

      if (!event.shiftKey && key === 'f') {
        event.preventDefault();
        executeShortcut({ type: 'find-in-column' });
        return;
      }

      if (!event.shiftKey && (key === '/' || key === '?')) {
        event.preventDefault();
        executeShortcut({ type: 'open-shortcuts-help' });
        return;
      }

      if (!event.shiftKey && /^[1-9]$/.test(key)) {
        event.preventDefault();
        executeShortcut({
          type: 'focus-column',
          index: Number.parseInt(key, 10) - 1,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const unsubscribeDesktopShortcut = window.desktop?.onAppShortcut(executeShortcut);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unsubscribeDesktopShortcut?.();
    };
  }, [executeShortcut]);

  const handleCheckUpdate = useCallback(async (manual = false) => {
    if (!window.desktop) {
      return;
    }
    setCheckingUpdate(true);
    try {
      const info = await window.desktop.checkAppUpdate();
      setUpdateInfo(info);
      if (manual) {
        if (info.error) {
          showToast('更新確認に失敗しました');
        } else if (info.hasUpdate) {
          showToast(`新バージョン v${info.latestVersion} が利用可能です`);
        } else {
          showToast(`最新バージョンです (v${info.currentVersion})`);
        }
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!window.desktop) {
      return;
    }
    const timer = window.setTimeout(() => {
      void handleCheckUpdate(false);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [handleCheckUpdate]);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      showToast('オフラインになりました');
    };
    const handleOnline = () => {
      setIsOffline(false);
      setOnlineRecoverSignal((n) => n + 1);
      showToast('オンラインに復帰しました');
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [showToast]);

  if (!workspace) {
    return <div className="app-shell" />;
  }

  const presets = workspace.presets ?? [];
  const activePresetId = workspace.activePresetId ?? presets[0]?.id ?? '';

  const handleUpdateColumn = (columnId: string, patch: Partial<TimelineColumn>) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return withUpdatedColumns(
        prev,
        prev.columns.map((col) => (col.id === columnId ? { ...col, ...patch } : col))
      );
    });
  };

  const handleDuplicateColumn = (columnId: string) => {
    const source = workspace.columns.find((col) => col.id === columnId);
    if (!source) {
      return;
    }
    const duplicated: TimelineColumn = {
      ...source,
      id: `col_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    };
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const idx = prev.columns.findIndex((col) => col.id === columnId);
      const nextColumns = [...prev.columns];
      nextColumns.splice(idx >= 0 ? idx + 1 : nextColumns.length, 0, duplicated);
      return withUpdatedColumns(prev, nextColumns);
    });
    setActiveColumnId(duplicated.id);
    showToast('カラムを複製しました');
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${duplicated.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });
  };

  const handleMoveColumn = (columnId: string, direction: -1 | 1) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const matchingIndices = prev.columns
        .map((col, idx) => ({ col, idx }))
        .filter(({ col }) => !hiddenAccountIds.includes(col.accountId));
      const pos = matchingIndices.findIndex(({ col }) => col.id === columnId);
      const targetPos = pos + direction;
      if (pos < 0 || targetPos < 0 || targetPos >= matchingIndices.length) {
        return prev;
      }
      const fromIdx = matchingIndices[pos].idx;
      const toIdx = matchingIndices[targetPos].idx;
      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(fromIdx, 1);
      nextColumns.splice(toIdx, 0, moved);
      return withUpdatedColumns(prev, nextColumns);
    });
  };

  const handleReorderColumn = (
    sourceId: string,
    targetId: string,
    edge: 'left' | 'right'
  ) => {
    if (sourceId === targetId) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const sourceIdx = prev.columns.findIndex((c) => c.id === sourceId);
      const targetIdx = prev.columns.findIndex((c) => c.id === targetId);
      if (sourceIdx < 0 || targetIdx < 0) {
        return prev;
      }
      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(sourceIdx, 1);
      const adjustedTargetIdx = nextColumns.findIndex((c) => c.id === targetId);
      const insertIdx = edge === 'left' ? adjustedTargetIdx : adjustedTargetIdx + 1;
      nextColumns.splice(insertIdx, 0, moved);
      return withUpdatedColumns(prev, nextColumns);
    });
  };

  const handleRemoveColumn = (columnId: string) => {
    if (removingColumnIds.includes(columnId)) {
      return;
    }
    setRemovingColumnIds((prev) => [...prev, columnId]);
    window.setTimeout(() => {
      delete rawColumnUnreadRef.current[columnId];
      delete staleBaselineRef.current[columnId];
      delete detailNotifColumnsRef.current[columnId];
      setColumnUnreadMap((prev) => {
        if (!(columnId in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[columnId];
        return next;
      });
      setWorkspace((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          columns: prev.columns.filter((col) => col.id !== columnId),
          presets: (prev.presets ?? []).map((preset) => ({
            ...preset,
            columns: preset.columns.filter((col) => col.id !== columnId),
          })),
        };
      });
      setRemovingColumnIds((prev) => prev.filter((id) => id !== columnId));
    }, 150);
  };

  const handleAddColumn = (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => {
    const account = accountMap.get(payload.accountId);
    if (!account) {
      return;
    }
    const nextColumn = createColumn({
      account,
      viewKind: payload.viewKind,
      url: payload.customUrl,
      width: payload.width,
      readOnly: payload.readOnly,
      compactMode: payload.compactMode,
    });
    setWorkspace((prev) =>
      prev ? withUpdatedColumns(prev, [...prev.columns, nextColumn]) : prev
    );
    setActiveColumnId(nextColumn.id);
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${nextColumn.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
    });
  };

  const resetColumnUnreadTracking = () => {
    rawColumnUnreadRef.current = {};
    staleBaselineRef.current = {};
    detailNotifColumnsRef.current = {};
    setColumnUnreadMap({});
  };

  const handleSelectPreset = (presetId: string) => {
    if (presetId === activePresetId) {
      return;
    }
    const targetPreset = presets.find((p) => p.id === presetId);
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const target = (prev.presets ?? []).find((p) => p.id === presetId);
      if (!target) {
        return prev;
      }
      return {
        ...prev,
        activePresetId: target.id,
        columns: target.columns,
      };
    });
    if (targetPreset) {
      showToast(`ワークスペース: ${targetPreset.name}`);
    }
  };

  const handleCreatePreset = (payload: { name: string; copyCurrent: boolean }) => {
    const nextPreset = createPreset(
      payload.name,
      payload.copyCurrent ? workspace.columns : [],
      payload.copyCurrent ? hiddenAccountIds : []
    );
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: [...(prev.presets ?? []), nextPreset],
        activePresetId: nextPreset.id,
        columns: nextPreset.columns,
      };
    });
  };

  const handleRenamePreset = (presetId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: (prev.presets ?? []).map((preset) =>
          preset.id === presetId ? { ...preset, name: trimmed } : preset
        ),
      };
    });
  };

  const handleDuplicatePreset = (presetId: string) => {
    const source = presets.find((p) => p.id === presetId);
    if (!source) {
      return;
    }
    const duplicated = createPreset(
      `${source.name} (コピー)`,
      source.columns,
      source.hiddenAccountIds ?? []
    );
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: [...(prev.presets ?? []), duplicated],
        activePresetId: duplicated.id,
        columns: duplicated.columns,
      };
    });
  };

  const handleDeletePreset = (presetId: string) => {
    if (presets.length <= 1) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const remaining = (prev.presets ?? []).filter((p) => p.id !== presetId);
      if (remaining.length === 0) {
        return prev;
      }
      const nextActive =
        prev.activePresetId === presetId
          ? remaining[0]
          : remaining.find((p) => p.id === prev.activePresetId) ?? remaining[0];
      return {
        ...prev,
        presets: remaining,
        activePresetId: nextActive.id,
        columns: nextActive.columns,
      };
    });
    if (activePresetId === presetId) {
      setActiveColumnId(null);
      resetColumnUnreadTracking();
    }
  };

  const handleAddAccount = (payload: {
    name: string;
    handle: string;
    service: ServiceKind;
    instanceUrl?: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    notificationsEnabled: boolean;
    dmNotificationsEnabled: boolean;
    openHomeColumn: boolean;
  }) => {
    const nextAccount = createAccount({
      name: payload.name,
      handle: payload.handle,
      service: payload.service,
      instanceUrl: payload.instanceUrl,
      color: payload.color,
      defaultReadOnly: payload.defaultReadOnly,
      notificationsEnabled: payload.notificationsEnabled,
      dmNotificationsEnabled: payload.dmNotificationsEnabled,
    });
    const createdColumn = payload.openHomeColumn
      ? createColumn({
          account: nextAccount,
          viewKind: 'home',
          width: 440,
          readOnly: nextAccount.defaultReadOnly,
          compactMode: true,
        })
      : null;
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const nextColumns = createdColumn ? [...prev.columns, createdColumn] : prev.columns;
      return withUpdatedColumns(
        {
          ...prev,
          accounts: [...prev.accounts, nextAccount],
        },
        nextColumns
      );
    });
    if (createdColumn) {
      setActiveColumnId(createdColumn.id);
      window.requestAnimationFrame(() => {
        const el = document.querySelector(`[data-column-id="${createdColumn.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
      });
    }
  };

  const handleDeleteAccount = (accountId: string) => {
    const target = accountMap.get(accountId);
    if (target && window.desktop) {
      void window.desktop.clearAccountSession(target.partition).catch(() => {});
    }
    delete prevUnreadByAccountRef.current[accountId];
    delete lastNotifiedAtRef.current[accountId];
    delete seenNotifIdsByAccountRef.current[accountId];
    for (const [colId, acctId] of Object.entries(detailNotifColumnsRef.current)) {
      if (acctId === accountId) {
        delete detailNotifColumnsRef.current[colId];
      }
    }
    for (const [colId, entry] of Object.entries(rawColumnUnreadRef.current)) {
      if (entry.accountId === accountId) {
        delete rawColumnUnreadRef.current[colId];
        delete staleBaselineRef.current[colId];
      }
    }
    setNotificationHistory((prevList) =>
      prevList.filter((entry) => entry.accountId !== accountId)
    );
    setColumnUnreadMap((prev) => {
      const next: Record<string, { accountId: string; counts: UnreadCounts }> = {};
      let changed = false;
      for (const [colId, entry] of Object.entries(prev)) {
        if (entry.accountId === accountId) {
          changed = true;
        } else {
          next[colId] = entry;
        }
      }
      return changed ? next : prev;
    });
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const nextPresets = (prev.presets ?? []).map((preset) => ({
        ...preset,
        columns: preset.columns.filter((c) => c.accountId !== accountId),
        hiddenAccountIds: (preset.hiddenAccountIds ?? []).filter(
          (id) => id !== accountId
        ),
      }));
      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== accountId),
        columns: prev.columns.filter((c) => c.accountId !== accountId),
        presets: nextPresets,
      };
    });
  };

  const handleResetSession = async (account: AccountProfile) => {
    if (window.desktop) {
      await window.desktop.clearAccountSession(account.partition);
    }
    setReloadSignalByAccount((prev) => ({
      ...prev,
      [account.id]: (prev[account.id] ?? 0) + 1,
    }));
  };

  const handleUpdateAccount = (
    accountId: string,
    patch: {
      name: string;
      handle: string;
      instanceUrl?: string;
      color: AccentColorId;
      defaultReadOnly: boolean;
    }
  ) => {
    const trimmed = patch.name.trim();
    if (!trimmed) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) => {
          if (account.id !== accountId) {
            return account;
          }
          const svc = getAccountService(account);
          const nextInstanceUrl = SERVICE_META[svc].supportsCustomInstance
            ? normalizeInstanceOrigin(svc, patch.instanceUrl)
            : undefined;
          return {
            ...account,
            name: trimmed,
            handle: patch.handle.trim().replace(/^@/, ''),
            ...(nextInstanceUrl ? { instanceUrl: nextInstanceUrl } : {}),
            color: patch.color,
            defaultReadOnly: patch.defaultReadOnly,
          };
        }),
      };
    });
    setNotificationHistory((prevList) =>
      prevList.map((entry) =>
        entry.accountId === accountId
          ? { ...entry, accountName: trimmed, accountColor: patch.color }
          : entry
      )
    );
  };

  const handleToggleAccountNotifications = (accountId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) =>
          account.id === accountId
            ? {
                ...account,
                notificationsEnabled: account.notificationsEnabled === false,
              }
            : account
        ),
      };
    });
  };

  const handleToggleAccountDmNotifications = (accountId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) => {
          if (account.id !== accountId) {
            return account;
          }
          const currentDmOn =
            (account.dmNotificationsEnabled ?? account.notificationsEnabled) !== false;
          return {
            ...account,
            dmNotificationsEnabled: !currentDmOn,
          };
        }),
      };
    });
  };

  const handleToggleAccountVisibility = (accountId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
      const current = active?.hiddenAccountIds ?? [];
      const next = current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId];
      return withUpdatedHiddenAccounts(prev, next);
    });
  };

  const handleShowAllAccounts = () => {
    setWorkspace((prev) => (prev ? withUpdatedHiddenAccounts(prev, []) : prev));
  };

  const handleJumpToAccountUnread = (accountId: string) => {
    const accountColumns = workspace.columns.filter((col) => col.accountId === accountId);
    if (accountColumns.length === 0) {
      return;
    }

    const accountUnread = unreadByAccount[accountId] ?? { notifications: 0, dm: 0 };
    const targetCol =
      (accountUnread.notifications > 0
        ? accountColumns.find((col) => col.viewKind === 'notifications')
        : undefined) ??
      (accountUnread.dm > 0
        ? accountColumns.find((col) => col.viewKind === 'messages')
        : undefined) ??
      accountColumns.find((col) => {
        const entry = columnUnreadMap[col.id];
        return entry && entry.counts.notifications + entry.counts.dm > 0;
      }) ??
      accountColumns[0];

    if (hiddenAccountIds.includes(accountId)) {
      setWorkspace((prev) => {
        if (!prev) {
          return prev;
        }
        const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
        const current = active?.hiddenAccountIds ?? [];
        return withUpdatedHiddenAccounts(
          prev,
          current.filter((id) => id !== accountId)
        );
      });
    }

    setActiveColumnId(targetCol.id);
    setHighlightedColumnId(targetCol.id);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      highlightTimerRef.current = null;
      setHighlightedColumnId(null);
    }, 900);

    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${targetCol.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  };

  const notificationHistoryUnreadCount = notificationHistory.reduce(
    (sum, item) => sum + (item.read ? 0 : 1),
    0
  );

  const handleSelectNotificationHistoryEntry = (entry: NotificationHistoryEntry) => {
    setNotificationHistory((prevList) =>
      prevList.map((item) => (item.id === entry.id ? { ...item, read: true } : item))
    );
    setNotificationHistoryOpen(false);

    const accountColumns = workspace.columns.filter(
      (col) => col.accountId === entry.accountId
    );
    if (accountColumns.length === 0) {
      showToast('このアカウントのカラムが現在のワークスペースにありません');
      return;
    }

    const preferredView = entry.kind === 'dm' ? 'messages' : 'notifications';
    const targetCol =
      accountColumns.find((col) => col.viewKind === preferredView) ?? accountColumns[0];

    if (hiddenAccountIds.includes(entry.accountId)) {
      setWorkspace((prev) => {
        if (!prev) {
          return prev;
        }
        const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
        const current = active?.hiddenAccountIds ?? [];
        return withUpdatedHiddenAccounts(
          prev,
          current.filter((id) => id !== entry.accountId)
        );
      });
    }

    setActiveColumnId(targetCol.id);
    setHighlightedColumnId(targetCol.id);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      highlightTimerRef.current = null;
      setHighlightedColumnId(null);
    }, 900);

    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${targetCol.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  };

  const handleMarkAllNotificationHistoryRead = () => {
    setNotificationHistory((prevList) =>
      prevList.map((item) => (item.read ? item : { ...item, read: true }))
    );
    showToast('通知履歴をすべて既読にしました');
  };

  const handleClearNotificationHistory = () => {
    setNotificationHistory([]);
    showToast('通知履歴をクリアしました');
  };

  const handleToggleMinimizeToTray = () => {
    const next = !Boolean(workspace.minimizeToTray);
    setWorkspace((prev) => (prev ? { ...prev, minimizeToTray: next } : prev));
    if (window.desktop) {
      void window.desktop.setMinimizeToTray(next).catch(() => {});
    }
    showToast(`トレイ常駐: ${next ? 'ON' : 'OFF'}`);
  };

  const handleToggleUnifyBackgroundTheme = () => {
    const next = workspace.unifyBackgroundTheme === false;
    setWorkspace((prev) =>
      prev ? { ...prev, unifyBackgroundTheme: next } : prev
    );
    showToast(`背景色統一: ${next ? 'ON' : 'OFF'}`);
  };

  const handleToggleQuietColumnHeaders = () => {
    const next = !Boolean(workspace.quietColumnHeaders);
    setWorkspace((prev) =>
      prev ? { ...prev, quietColumnHeaders: next } : prev
    );
    showToast(`静音ヘッダー: ${next ? 'ON' : 'OFF'}`);
  };

  const handleEqualizeColumnWidths = () => {
    if (visibleColumns.length === 0) {
      return;
    }
    const stageWidth = deckStageRef.current?.clientWidth ?? window.innerWidth;
    const fitWidth = Math.min(
      760,
      Math.max(320, Math.floor(stageWidth / visibleColumns.length))
    );
    const alreadyFitted = visibleColumns.every(
      (col) => Math.abs(col.width - fitWidth) <= 2
    );
    const targetWidth = alreadyFitted ? 440 : fitWidth;

    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const visibleIds = new Set(visibleColumns.map((c) => c.id));
      return withUpdatedColumns(
        prev,
        prev.columns.map((col) =>
          visibleIds.has(col.id) ? { ...col, width: targetWidth } : col
        )
      );
    });
    showToast(
      alreadyFitted
        ? '全カラムを 440px に統一しました'
        : `全カラムを均等幅（${targetWidth}px）に揃えました`
    );
  };

  const handleMoveAccount = (accountId: string, direction: -1 | 1) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const idx = prev.accounts.findIndex((a) => a.id === accountId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.accounts.length) {
        return prev;
      }
      const nextAccounts = [...prev.accounts];
      const [moved] = nextAccounts.splice(idx, 1);
      nextAccounts.splice(targetIdx, 0, moved);
      return { ...prev, accounts: nextAccounts };
    });
  };

  const handleUpdateMutedKeywords = (keywords: string[]) => {
    setWorkspace((prev) => (prev ? { ...prev, mutedKeywords: keywords } : prev));
  };

  const handleUpdateNotificationPreferences = (next: NotificationPreferences) => {
    setWorkspace((prev) =>
      prev ? { ...prev, notificationPreferences: next } : prev
    );
  };

  const handleExportWorkspace = async (): Promise<boolean> => {
    if (window.desktop) {
      return window.desktop.exportWorkspace(workspace);
    }
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `multitimeline-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    return true;
  };

  const handleImportWorkspace = async (): Promise<boolean> => {
    if (!window.desktop) {
      return false;
    }
    const imported = await window.desktop.importWorkspace();
    if (!imported) {
      return false;
    }
    const normalized = normalizeWorkspaceState(imported);
    prevUnreadByAccountRef.current = {};
    lastNotifiedAtRef.current = {};
    seenNotifIdsByAccountRef.current = {};
    resetColumnUnreadTracking();
    setActiveColumnId(null);
    setWorkspace(normalized);
    if (window.desktop) {
      void window.desktop
        .setMinimizeToTray(Boolean(normalized.minimizeToTray))
        .catch(() => {});
    }
    return true;
  };

  const handleLaunchCompose = (payload: {
    accounts: AccountProfile[];
    text: string;
  }) => {
    payload.accounts.forEach((account, idx) => {
      const service = getAccountService(account);
      if (window.desktop) {
        void window.desktop
          .openQuickPost({
            partition: account.partition,
            accountName: account.name,
            service,
            instanceUrl: account.instanceUrl,
            initialText: payload.text,
            windowOffset: idx * 32,
          })
          .catch(() => {});
      } else {
        window.open(
          getServiceComposeUrl(service, account.instanceUrl, payload.text),
          '_blank',
          'noopener,noreferrer'
        );
      }
    });
  };

  const handleCrossSearchSubmit = (payload: {
    query: string;
    accountIds: string[];
  }) => {
    const newColumns: TimelineColumn[] = [];
    for (const accountId of payload.accountIds) {
      const account = accountMap.get(accountId);
      if (!account) {
        continue;
      }
      const service = getAccountService(account);
      const searchUrl = getServiceSearchUrl(service, payload.query, account.instanceUrl);
      newColumns.push(
        createColumn({
          account,
          viewKind: 'search',
          title: `検索: ${payload.query}`,
          url: searchUrl,
          width: 440,
          readOnly: account.defaultReadOnly,
          compactMode: true,
        })
      );
    }

    if (newColumns.length === 0) {
      return;
    }

    const firstNewId = newColumns[0].id;
    const targetAccountIdSet = new Set(payload.accountIds);
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const withCols = withUpdatedColumns(prev, [...prev.columns, ...newColumns]);
      const activePreset = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
      const currentHidden = activePreset?.hiddenAccountIds ?? [];
      const nextHidden = currentHidden.filter((id) => !targetAccountIdSet.has(id));
      return nextHidden.length !== currentHidden.length
        ? withUpdatedHiddenAccounts(withCols, nextHidden)
        : withCols;
    });

    setActiveColumnId(firstNewId);
    showToast(`「${payload.query}」を ${newColumns.length} カラムで検索`);
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${firstNewId}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    });
  };

  const applyThemeChange = (nextTheme: ThemeMode) => {
    const prevIsDark = THEME_META[resolvedTheme].isDark;
    const nextResolved: ResolvedTheme =
      nextTheme === 'system'
        ? window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : nextTheme;
    const nextIsDark = THEME_META[nextResolved].isDark;

    setWorkspace((prev) => (prev ? { ...prev, theme: nextTheme } : prev));

    const xAccountIds = workspace.accounts
      .filter((acc) => getAccountService(acc) === 'x')
      .map((acc) => acc.id);
    const hasXColumn = workspace.columns.some((col) =>
      xAccountIds.includes(col.accountId)
    );

    if (prevIsDark !== nextIsDark && hasXColumn) {
      showToast(`テーマ: ${THEME_META[nextTheme].label}`, {
        label: 'Xを再読み込み',
        onClick: () => {
          setReloadSignalByAccount((prev) => {
            const next = { ...prev };
            for (const id of xAccountIds) {
              next[id] = (next[id] ?? 0) + 1;
            }
            return next;
          });
          setToastState(null);
        },
      });
    } else {
      showToast(`テーマ: ${THEME_META[nextTheme].label}`);
    }
  };

  const handleSelectTheme = (nextTheme: ThemeMode) => {
    applyThemeChange(nextTheme);
  };

  const handleToggleTheme = () => {
    const order: ThemeMode[] = ['dark', 'slate', 'light', 'paper', 'system'];
    const idx = order.indexOf(workspace.theme);
    const nextTheme = order[(idx + 1) % order.length];
    applyThemeChange(nextTheme);
  };

  const handleOpenUpdateRelease = (url?: string) => {
    const targetUrl =
      url ??
      updateInfo?.releaseUrl ??
      'https://github.com/son1do/MultiTimeline/releases/latest';
    if (window.desktop) {
      void window.desktop.openExternal(targetUrl).catch(() => {});
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="app-shell"
      data-quiet-headers={Boolean(workspace.quietColumnHeaders)}
    >
      <TopBar
        presets={presets}
        activePresetId={activePresetId}
        accounts={workspace.accounts}
        unreadByAccount={unreadByAccount}
        visibleColumnCount={visibleColumns.length}
        hiddenAccountIds={hiddenAccountIds}
        theme={workspace.theme}
        minimizeToTray={Boolean(workspace.minimizeToTray)}
        onSelectPreset={handleSelectPreset}
        onOpenPresetManager={() => setPresetManagerOpen(true)}
        onToggleAccountVisibility={handleToggleAccountVisibility}
        onShowAllAccounts={handleShowAllAccounts}
        onJumpToAccountUnread={handleJumpToAccountUnread}
        onReloadAll={() => {
          setReloadSignal((n) => n + 1);
          showToast('全カラムを再読み込みしました');
        }}
        onScrollAllTop={() => {
          setScrollTopSignal((n) => n + 1);
          showToast('全カラムを先頭へ戻しました');
        }}
        onEqualizeColumnWidths={handleEqualizeColumnWidths}
        onOpenCrossSearch={() => setCrossSearchOpen(true)}
        onOpenQuickPost={() => setQuickPostOpen(true)}
        onOpenAddColumn={() => setAddColumnOpen(true)}
        onOpenAccountManager={() => setAccountManagerOpen(true)}
        notificationHistoryUnreadCount={notificationHistoryUnreadCount}
        isNotificationHistoryOpen={notificationHistoryOpen}
        onOpenNotificationHistory={() =>
          setNotificationHistoryOpen((prev) => !prev)
        }
        availableUpdate={updateInfo}
        onOpenUpdateRelease={() => handleOpenUpdateRelease()}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcutsHelp={() => setShortcutsOpen(true)}
        onToggleMinimizeToTray={handleToggleMinimizeToTray}
        onToggleTheme={handleToggleTheme}
      />

      {isOffline && (
        <div className="offline-banner" role="status" aria-live="polite">
          <WifiOff size={13} strokeWidth={1.85} />
          <span>
            オフライン状態です — ネットワーク復帰時にエラー状態のカラムを自動で再読み込みします
          </span>
        </div>
      )}

      <div className="deck-viewport">
        <div
          className="deck-edge-fade deck-edge-fade-left"
          data-visible={scrollFade.left}
          aria-hidden="true"
        />
        <div
          className="deck-edge-fade deck-edge-fade-right"
          data-visible={scrollFade.right}
          aria-hidden="true"
        />
        <main
          ref={deckStageRef}
          className="deck-stage"
          data-dragging={Boolean(draggingColumnId)}
        >
        {visibleColumns.length === 0 && (
          <div className="deck-empty">
            <div className="empty-quickstart-card">
              <div className="empty-quickstart-header">
                <h2>
                  {workspace.columns.length > 0 && hiddenAccountIds.length > 0
                    ? 'すべてのアカウントが非表示になっています'
                    : '表示中のカラムがありません'}
                </h2>
                <p>
                  {workspace.accounts.length === 0
                    ? 'まずアカウント枠を作成してから、タイムラインカラムを追加してください。'
                    : 'ショートカットまたは以下のアクションからタイムラインを開けます。'}
                </p>
              </div>

              <div className="empty-action-list">
                {workspace.columns.length > 0 && hiddenAccountIds.length > 0 && (
                  <button
                    type="button"
                    className="empty-action-row"
                    onClick={handleShowAllAccounts}
                  >
                    <span className="empty-action-label">
                      <Users size={14} strokeWidth={1.75} />
                      <span>非表示アカウントをすべて表示</span>
                    </span>
                    <span className="mono-value">{hiddenAccountIds.length}件</span>
                  </button>
                )}

                <button
                  type="button"
                  className="empty-action-row"
                  disabled={workspace.accounts.length === 0}
                  onClick={() => setAddColumnOpen(true)}
                >
                  <span className="empty-action-label">
                    <Plus size={14} strokeWidth={1.8} />
                    <span>カラムを追加</span>
                  </span>
                  <span className="shortcut-keys">
                    <kbd className="kbd-chip">Ctrl</kbd>
                    <span className="shortcut-plus">+</span>
                    <kbd className="kbd-chip">N</kbd>
                  </span>
                </button>

                <button
                  type="button"
                  className="empty-action-row"
                  disabled={workspace.accounts.length === 0}
                  onClick={() => setCrossSearchOpen(true)}
                >
                  <span className="empty-action-label">
                    <Search size={14} strokeWidth={1.75} />
                    <span>クロスサービス一括検索</span>
                  </span>
                  <span className="shortcut-keys">
                    <kbd className="kbd-chip">Ctrl</kbd>
                    <span className="shortcut-plus">+</span>
                    <kbd className="kbd-chip">K</kbd>
                  </span>
                </button>

                <button
                  type="button"
                  className="empty-action-row"
                  disabled={workspace.accounts.length === 0}
                  onClick={() => setQuickPostOpen(true)}
                >
                  <span className="empty-action-label">
                    <PenSquare size={14} strokeWidth={1.75} />
                    <span>クイックポスト / クロスポスト</span>
                  </span>
                  <span className="shortcut-keys">
                    <kbd className="kbd-chip">Ctrl</kbd>
                    <span className="shortcut-plus">+</span>
                    <kbd className="kbd-chip">Shift</kbd>
                    <span className="shortcut-plus">+</span>
                    <kbd className="kbd-chip">P</kbd>
                  </span>
                </button>

                <button
                  type="button"
                  className="empty-action-row"
                  onClick={() => setAccountManagerOpen(true)}
                >
                  <span className="empty-action-label">
                    <Users size={14} strokeWidth={1.75} />
                    <span>アカウント管理（X / Bluesky / Threads / Mastodon / Misskey）</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
        {workspace.columns.map((column) => {
          const account = accountMap.get(column.accountId);
          if (!account) {
            return null;
          }
          const isHidden = hiddenAccountIds.includes(column.accountId);
          const visibleIndex = visibleColumns.findIndex((c) => c.id === column.id);
          return (
            <TimelineColumnView
              key={column.id}
              column={column}
              account={account}
              unreadCounts={unreadByAccount[account.id] ?? { notifications: 0, dm: 0 }}
              mutedKeywords={workspace.mutedKeywords ?? []}
              resolvedTheme={resolvedTheme}
              unifyBackgroundTheme={workspace.unifyBackgroundTheme !== false}
              index={visibleIndex >= 0 ? visibleIndex : 0}
              totalCount={visibleColumns.length}
              isHidden={isHidden}
              isActive={activeColumnId === column.id}
              isHighlighted={highlightedColumnId === column.id}
              isRemoving={removingColumnIds.includes(column.id)}
              isDragging={draggingColumnId === column.id}
              dropEdge={
                dropTarget &&
                dropTarget.columnId === column.id &&
                draggingColumnId !== column.id
                  ? dropTarget.edge
                  : null
              }
              reloadSignal={reloadSignal + (reloadSignalByAccount[account.id] ?? 0)}
              safeReloadSignal={safeReloadSignal}
              onlineRecoverSignal={onlineRecoverSignal}
              isOffline={isOffline}
              scrollTopSignal={scrollTopSignal}
              findOpenSignal={findSignalByColumn[column.id] ?? 0}
              onFocusColumn={setActiveColumnId}
              onUpdateColumn={handleUpdateColumn}
              onDuplicateColumn={handleDuplicateColumn}
              onMoveColumn={handleMoveColumn}
              onRemoveColumn={handleRemoveColumn}
              onResizeStateChange={setIsAnyResizing}
              onReportUnreadCounts={handleReportUnreadCounts}
              onReportNotificationItems={handleReportNotificationItems}
              onMarkAccountRead={handleMarkAccountRead}
              onDragStartColumn={setDraggingColumnId}
              onDragOverColumn={(columnId, edge) =>
                setDropTarget((prev) =>
                  prev && prev.columnId === columnId && prev.edge === edge
                    ? prev
                    : { columnId, edge }
                )
              }
              onDropColumn={(targetId, edge) => {
                if (draggingColumnId) {
                  handleReorderColumn(draggingColumnId, targetId, edge);
                }
                setDraggingColumnId(null);
                setDropTarget(null);
              }}
              onDragEndColumn={() => {
                setDraggingColumnId(null);
                setDropTarget(null);
              }}
            />
          );
        })}
        </main>
      </div>

      {isAnyResizing && <div className="resize-overlay-shield" />}

      <AddColumnDialog
        open={addColumnOpen}
        accounts={workspace.accounts}
        defaultAccountId={
          workspace.accounts.find((a) => !hiddenAccountIds.includes(a.id))?.id ?? null
        }
        onClose={() => setAddColumnOpen(false)}
        onSubmit={handleAddColumn}
      />

      <AccountManagerDialog
        open={accountManagerOpen}
        accounts={workspace.accounts}
        columnCountByAccount={columnCountByAccount}
        onClose={() => setAccountManagerOpen(false)}
        onAddAccount={handleAddAccount}
        onUpdateAccount={handleUpdateAccount}
        onToggleNotifications={handleToggleAccountNotifications}
        onToggleDmNotifications={handleToggleAccountDmNotifications}
        onMoveAccount={handleMoveAccount}
        onResetSession={handleResetSession}
        onDeleteAccount={handleDeleteAccount}
      />

      <PresetManagerDialog
        open={presetManagerOpen}
        presets={presets}
        activePresetId={activePresetId}
        onClose={() => setPresetManagerOpen(false)}
        onSelectPreset={handleSelectPreset}
        onCreatePreset={handleCreatePreset}
        onRenamePreset={handleRenamePreset}
        onDuplicatePreset={handleDuplicatePreset}
        onDeletePreset={handleDeletePreset}
      />

      <QuickPostDialog
        open={quickPostOpen}
        accounts={workspace.accounts}
        onClose={() => setQuickPostOpen(false)}
        onLaunchCompose={handleLaunchCompose}
      />

      <CrossSearchDialog
        open={crossSearchOpen}
        accounts={workspace.accounts}
        onClose={() => setCrossSearchOpen(false)}
        onSubmit={handleCrossSearchSubmit}
      />

      <SettingsDialog
        open={settingsOpen}
        theme={workspace.theme}
        minimizeToTray={Boolean(workspace.minimizeToTray)}
        unifyBackgroundTheme={workspace.unifyBackgroundTheme !== false}
        quietColumnHeaders={Boolean(workspace.quietColumnHeaders)}
        mutedKeywords={workspace.mutedKeywords ?? []}
        notificationPreferences={notificationPreferences}
        onClose={() => setSettingsOpen(false)}
        onSelectTheme={handleSelectTheme}
        onToggleMinimizeToTray={handleToggleMinimizeToTray}
        onToggleUnifyBackgroundTheme={handleToggleUnifyBackgroundTheme}
        onToggleQuietColumnHeaders={handleToggleQuietColumnHeaders}
        onUpdateMutedKeywords={handleUpdateMutedKeywords}
        onUpdateNotificationPreferences={handleUpdateNotificationPreferences}
        onExportWorkspace={handleExportWorkspace}
        onImportWorkspace={handleImportWorkspace}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        onCheckUpdate={() => handleCheckUpdate(true)}
        onOpenUpdateRelease={handleOpenUpdateRelease}
      />

      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <NotificationHistoryDrawer
        open={notificationHistoryOpen}
        entries={notificationHistory}
        accounts={workspace.accounts}
        onClose={() => setNotificationHistoryOpen(false)}
        onSelectEntry={handleSelectNotificationHistoryEntry}
        onMarkAllRead={handleMarkAllNotificationHistoryRead}
        onClearHistory={handleClearNotificationHistory}
      />

      <div
        className="status-toast"
        data-visible={Boolean(toastState)}
        data-interactive={Boolean(toastState?.actionLabel)}
        role="status"
        aria-live="polite"
      >
        <span>{toastState?.message ?? ''}</span>
        {toastState?.actionLabel && toastState.onAction && (
          <button
            type="button"
            className="status-toast-action"
            onClick={toastState.onAction}
          >
            {toastState.actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
