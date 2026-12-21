import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns3,
  Info,
  PenSquare,
  Plus,
  Search,
  Users,
  WifiOff,
} from 'lucide-react';
import type {
  AccentColorId,
  AccountProfile,
  AppShortcutAction,
  ColumnViewKind,
  DndSchedule,
  MediaGalleryPayload,
  NotificationHistoryEntry,
  NotificationPreferences,
  ReadLaterItem,
  ResolvedTheme,
  ServiceKind,
  ThemeMode,
  TimelineColumn,
  WorkspaceState,
} from '../shared/types';
import {
  ACCENT_COLORS,
  getAccountService,
  getServiceComposeUrl,
  getServiceSearchUrl,
  normalizeInstanceOrigin,
  SERVICE_META,
  stripTrackingParams,
  THEME_META,
} from '../shared/types';
import {
  createAccount,
  createColumn,
  createId,
  createPreset,
  loadWorkspaceState,
  normalizeWorkspaceState,
  saveWorkspaceState,
} from './lib/workspaceStorage';
import { TopBar } from './components/TopBar';
import { ServiceGlyph } from './components/ServiceGlyph';
import { TimelineColumnView } from './components/TimelineColumnView';

const AddColumnDialog = lazy(() =>
  import('./components/AddColumnDialog').then((m) => ({ default: m.AddColumnDialog }))
);
const AccountManagerDialog = lazy(() =>
  import('./components/AccountManagerDialog').then((m) => ({
    default: m.AccountManagerDialog,
  }))
);
const PresetManagerDialog = lazy(() =>
  import('./components/PresetManagerDialog').then((m) => ({
    default: m.PresetManagerDialog,
  }))
);
const QuickPostDialog = lazy(() =>
  import('./components/QuickPostDialog').then((m) => ({ default: m.QuickPostDialog }))
);
const MediaGalleryOverlay = lazy(() =>
  import('./components/MediaGalleryOverlay').then((m) => ({
    default: m.MediaGalleryOverlay,
  }))
);
const CrossSearchDialog = lazy(() =>
  import('./components/CrossSearchDialog').then((m) => ({ default: m.CrossSearchDialog }))
);
const SettingsDialog = lazy(() =>
  import('./components/SettingsDialog').then((m) => ({ default: m.SettingsDialog }))
);
const ShortcutsDialog = lazy(() =>
  import('./components/ShortcutsDialog').then((m) => ({ default: m.ShortcutsDialog }))
);
const NotificationHistoryDrawer = lazy(() =>
  import('./components/NotificationHistoryDrawer').then((m) => ({
    default: m.NotificationHistoryDrawer,
  }))
);
const ReadLaterDrawer = lazy(() =>
  import('./components/ReadLaterDrawer').then((m) => ({
    default: m.ReadLaterDrawer,
  }))
);
import { useToast } from './hooks/useToast';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useNotificationHistory } from './hooks/useNotificationHistory';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useUnreadNotifications } from './hooks/useUnreadNotifications';
import { playNotificationSound } from './lib/notificationSound';
import {
  areSameNormalizedUrl,
  extractDroppedUrl,
  extractPageHintFromUrl,
  findMatchingAccountForUrl,
} from './lib/columnUrlHelpers';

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
  const [pendingQuickPostDraft, setPendingQuickPostDraft] = useState<string | null>(
    null
  );
  const [crossSearchOpen, setCrossSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notificationHistoryOpen, setNotificationHistoryOpen] = useState(false);
  const [readLaterOpen, setReadLaterOpen] = useState(false);
  const [mediaGallery, setMediaGallery] = useState<MediaGalleryPayload | null>(null);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('dark');
  const [dndClockTick, setDndClockTick] = useState<number>(() => Date.now());
  const [startupMs, setStartupMs] = useState<number | null>(null);
  const [loadTimingByColumn, setLoadTimingByColumn] = useState<
    Record<string, { loadMs: number; updatedAt: number }>
  >({});
  const [isNarrowWindow, setIsNarrowWindow] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 560
  );

  useEffect(() => {
    if (!workspace || startupMs !== null) {
      return;
    }
    setStartupMs(Math.max(1, Math.round(performance.now())));
  }, [workspace, startupMs]);

  useEffect(() => {
    const handleResize = () => {
      setIsNarrowWindow(window.innerWidth <= 560);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const { toastState, showToast, dismissToast } = useToast();
  const { isOffline, onlineRecoverSignal } = useNetworkStatus(showToast);
  const openSettingsForUpdate = useCallback(() => {
    setSettingsOpen(true);
  }, []);
  const {
    updateInfo,
    checkingUpdate,
    checkUpdate: handleCheckUpdate,
    openUpdateRelease: handleOpenUpdateRelease,
  } = useAppUpdate(showToast, openSettingsForUpdate);
  const {
    entries: notificationHistory,
    unreadCount: notificationHistoryUnreadCount,
    appendEntries: appendNotificationHistory,
    markEntryRead: markHistoryEntryRead,
    markAccountKindRead: markHistoryAccountKindRead,
    markAllRead: markAllHistoryRead,
    clearAll: clearAllHistory,
    removeAccountEntries: removeAccountHistory,
    syncAccountMeta: syncAccountHistoryMeta,
  } = useNotificationHistory();
  const [reloadSignal, setReloadSignal] = useState(0);
  const [safeReloadSignal, setSafeReloadSignal] = useState(0);
  const [reloadSignalByAccount, setReloadSignalByAccount] = useState<
    Record<string, number>
  >({});
  const [scrollTopSignal, setScrollTopSignal] = useState(0);
  const [findSignalByColumn, setFindSignalByColumn] = useState<Record<string, number>>(
    {}
  );
  const [historyNavByColumn, setHistoryNavByColumn] = useState<
    Record<string, { seq: number; direction: 'back' | 'forward' }>
  >({});
  const [isAnyResizing, setIsAnyResizing] = useState(false);
  const [presetSwitching, setPresetSwitching] = useState(false);
  const prevActivePresetIdRef = useRef<string | null>(null);

  useEffect(() => {
    const currentId = workspace?.activePresetId ?? null;
    if (!currentId) {
      return;
    }
    if (prevActivePresetIdRef.current && prevActivePresetIdRef.current !== currentId) {
      setPresetSwitching(true);
      const timer = window.setTimeout(() => {
        setPresetSwitching(false);
      }, 140);
      prevActivePresetIdRef.current = currentId;
      return () => {
        window.clearTimeout(timer);
      };
    }
    prevActivePresetIdRef.current = currentId;
  }, [workspace?.activePresetId]);
  const [activeColumnId, setActiveColumnId] = useState<string | null>(null);
  const [highlightedColumnId, setHighlightedColumnId] = useState<string | null>(null);
  const [removingColumnIds, setRemovingColumnIds] = useState<string[]>([]);
  const [scrollFade, setScrollFade] = useState({ left: false, right: false });
  const [deckMinimap, setDeckMinimap] = useState({
    overflowing: false,
    viewportLeftPct: 0,
    viewportWidthPct: 100,
  });
  const [draggingColumnId, setDraggingColumnId] = useState<string | null>(null);
  const [externalUrlDropActive, setExternalUrlDropActive] = useState(false);
  const [dropTarget, setDropTarget] = useState<{
    columnId: string;
    edge: 'left' | 'right';
  } | null>(null);
  const deckStageRef = useRef<HTMLElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const latestWorkspaceRef = useRef<WorkspaceState | null>(null);
  const hasPendingSaveRef = useRef(false);

  const dndUntil = workspace?.dndUntil ?? null;
  const dndSchedule = workspace?.dndSchedule;
  const isInScheduledDnd = (() => {
    if (!dndSchedule?.enabled) {
      return false;
    }
    const parseMinutes = (hhmm: string): number | null => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
      if (!m) {
        return null;
      }
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (h < 0 || h > 23 || min < 0 || min > 59) {
        return null;
      }
      return h * 60 + min;
    };
    const startMin = parseMinutes(dndSchedule.startTime);
    const endMin = parseMinutes(dndSchedule.endTime);
    if (startMin === null || endMin === null || startMin === endMin) {
      return false;
    }
    const nowDate = new Date(dndClockTick);
    const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();
    if (startMin < endMin) {
      return currentMin >= startMin && currentMin < endMin;
    }
    return currentMin >= startMin || currentMin < endMin;
  })();

  const dndActive =
    dndUntil === -1 ||
    (typeof dndUntil === 'number' && dndUntil > dndClockTick) ||
    isInScheduledDnd;

  useEffect(() => {
    if (!dndSchedule?.enabled) {
      return;
    }
    setDndClockTick(Date.now());
    const timer = window.setInterval(() => {
      setDndClockTick(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [dndSchedule?.enabled, dndSchedule?.startTime, dndSchedule?.endTime]);

  const autoCleanCacheLimitMB = workspace?.autoCleanCacheLimitMB ?? 0;
  const didRunAutoCacheCleanRef = useRef(false);

  useEffect(() => {
    if (
      !window.desktop ||
      autoCleanCacheLimitMB <= 0 ||
      didRunAutoCacheCleanRef.current ||
      !workspace ||
      workspace.accounts.length === 0
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (didRunAutoCacheCleanRef.current) {
        return;
      }
      didRunAutoCacheCleanRef.current = true;
      const accountsSnapshot = latestWorkspaceRef.current?.accounts ?? [];
      void Promise.all(
        accountsSnapshot.map((acc) =>
          window.desktop!.getSessionCacheSize(acc.partition).catch(() => 0)
        )
      )
        .then(async (sizes) => {
          const totalBytes = sizes.reduce((sum, n) => sum + n, 0);
          const totalMB = Math.round(totalBytes / (1024 * 1024));
          if (totalMB <= autoCleanCacheLimitMB) {
            return;
          }
          await Promise.all(
            accountsSnapshot.map((acc) =>
              window.desktop!.clearSessionCache(acc.partition).catch(() => {})
            )
          );
          showToast(
            `合計キャッシュ (${totalMB} MB) が上限を超えたため自動クリーンしました`
          );
        })
        .catch(() => {});
    }, 12_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [autoCleanCacheLimitMB, workspace, showToast]);

  const lastMemoryGuardAtRef = useRef<number>(0);
  const memoryLimitMB = workspace?.memoryLimitMB ?? 0;

  useEffect(() => {
    if (!window.desktop || memoryLimitMB <= 0) {
      return;
    }
    const checkMemoryLimit = () => {
      const now = Date.now();
      if (now - lastMemoryGuardAtRef.current < 5 * 60 * 1000) {
        return;
      }
      void window.desktop
        ?.getMemoryMetrics()
        .then((metrics) => {
          const webviewMB = Math.round(metrics.webviewWorkingSetKB / 1024);
          if (webviewMB <= memoryLimitMB) {
            return;
          }
          lastMemoryGuardAtRef.current = Date.now();
          const currentWs = latestWorkspaceRef.current;
          if (currentWs && !currentWs.sleepHiddenColumns) {
            setWorkspace((prev) =>
              prev ? { ...prev, sleepHiddenColumns: true } : prev
            );
            showToast(
              `WebView メモリが上限 (${memoryLimitMB} MB) を超えたため非表示カラムの省メモリ休止を有効にしました`
            );
            return;
          }
          const heaviest = [...metrics.webviews].sort(
            (a, b) => b.workingSetKB - a.workingSetKB
          )[0];
          if (heaviest) {
            void window.desktop?.reloadWebContents(heaviest.webContentsId).catch(() => {});
            showToast(
              `WebView メモリ上限 (${memoryLimitMB} MB) 超過により高負荷カラムを自動リフレッシュしました`
            );
          }
        })
        .catch(() => {});
    };
    const timer = window.setInterval(checkMemoryLimit, 2 * 60 * 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [memoryLimitMB, showToast]);

  useEffect(() => {
    if (typeof dndUntil !== 'number' || dndUntil <= 0) {
      return;
    }
    const now = Date.now();
    if (dndUntil <= now) {
      setWorkspace((prev) => (prev ? { ...prev, dndUntil: null } : prev));
      return;
    }
    const expireTimer = window.setTimeout(() => {
      setDndClockTick(Date.now());
      setWorkspace((prev) => (prev ? { ...prev, dndUntil: null } : prev));
      showToast('おやすみモードが終了しました');
    }, dndUntil - now);
    const tickTimer = window.setInterval(() => {
      setDndClockTick(Date.now());
    }, 30_000);
    return () => {
      window.clearTimeout(expireTimer);
      window.clearInterval(tickTimer);
    };
  }, [dndUntil, showToast]);

  const {
    columnUnreadMap,
    unreadByAccount,
    notificationPreferences,
    extendNotifyWarmup,
    handleReportUnreadCounts,
    handleReportNotificationItems,
    handleMarkAccountRead,
    cleanupColumnUnread,
    cleanupAccountUnread,
    resetAllUnread,
  } = useUnreadNotifications({
    workspace,
    latestWorkspaceRef,
    dndActive,
    onlineRecoverSignal,
    reloadSignal,
    appendNotificationHistory,
    markHistoryAccountKindRead,
  });

  useEffect(() => {
    let active = true;
    void loadWorkspaceState().then((loaded) => {
      if (active) {
        extendNotifyWarmup(8000);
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
    let themeSwitchTimer: number | null = null;
    const applyResolvedTheme = () => {
      const resolved: ResolvedTheme =
        workspace.theme === 'system'
          ? mediaQuery.matches
            ? 'light'
            : 'dark'
          : workspace.theme;
      const prevTheme = document.documentElement.dataset.theme;
      if (prevTheme && prevTheme !== resolved) {
        document.documentElement.dataset.themeSwitching = 'true';
        if (themeSwitchTimer !== null) {
          window.clearTimeout(themeSwitchTimer);
        }
        themeSwitchTimer = window.setTimeout(() => {
          themeSwitchTimer = null;
          delete document.documentElement.dataset.themeSwitching;
        }, 210);
      }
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
      if (themeSwitchTimer !== null) {
        window.clearTimeout(themeSwitchTimer);
      }
      mediaQuery.removeEventListener('change', applyResolvedTheme);
    };
  }, [workspace?.theme]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    void window.desktop
      ?.setAlwaysOnTop(Boolean(workspace.alwaysOnTop))
      .catch(() => {});
  }, [workspace?.alwaysOnTop]);

  useEffect(() => {
    void window.desktop?.setTrayDndState(dndActive).catch(() => {});
  }, [dndActive]);

  const addReadLaterItem = (payload: {
    url: string;
    title?: string;
    snippet?: string;
    note?: string;
    service?: ServiceKind | null;
  }) => {
    const rawUrl = payload.url.trim();
    let cleanUrl = rawUrl;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        showToast('http / https の URL のみ保存できます', undefined, 'warning');
        return;
      }
      cleanUrl = stripTrackingParams(parsed.toString());
    } catch {
      showToast('有効な URL を入力してください', undefined, 'warning');
      return;
    }

    const current = latestWorkspaceRef.current;
    const existing = current?.readLaterItems ?? [];
    if (existing.some((item) => areSameNormalizedUrl(item.url, cleanUrl))) {
      showToast('すでに「あとで読む」に保存済みです');
      return;
    }

    const matchedAcc = current
      ? findMatchingAccountForUrl(cleanUrl, current.accounts)
      : null;
    const resolvedService =
      payload.service !== undefined
        ? payload.service
        : matchedAcc
          ? getAccountService(matchedAcc)
          : null;

    const nextItem: ReadLaterItem = {
      id: createId('rl'),
      url: cleanUrl,
      title: payload.title?.trim() || extractPageHintFromUrl(cleanUrl) || cleanUrl,
      ...(payload.snippet ? { snippet: payload.snippet } : {}),
      ...(payload.note ? { note: payload.note } : {}),
      service: resolvedService,
      savedAt: Date.now(),
    };

    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const prevItems = prev.readLaterItems ?? [];
      if (prevItems.some((item) => areSameNormalizedUrl(item.url, cleanUrl))) {
        return prev;
      }
      return {
        ...prev,
        readLaterItems: [nextItem, ...prevItems].slice(0, 200),
      };
    });
    showToast('「あとで読む」に保存しました');
  };

  const addReadLaterItemRef = useRef(addReadLaterItem);
  addReadLaterItemRef.current = addReadLaterItem;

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
      extendNotifyWarmup(8000);
      setSafeReloadSignal((n) => n + 1);
    });
    const unsubscribeTray = window.desktop?.onMinimizeToTrayChanged((enabled) => {
      setWorkspace((prev) => (prev ? { ...prev, minimizeToTray: enabled } : prev));
    });
    const unsubscribeAlwaysOnTop = window.desktop?.onAlwaysOnTopChanged((enabled) => {
      setWorkspace((prev) => (prev ? { ...prev, alwaysOnTop: enabled } : prev));
    });
    const unsubscribeTrayAction = window.desktop?.onTrayAction((action) => {
      if (action === 'reload-all') {
        extendNotifyWarmup(8000);
        setReloadSignal((n) => n + 1);
      } else if (action === 'open-quick-post') {
        setQuickPostOpen(true);
      } else if (
        typeof action === 'object' &&
        action !== null &&
        action.type === 'switch-preset'
      ) {
        extendNotifyWarmup(6000);
        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const target = (prev.presets ?? []).find((p) => p.id === action.presetId);
          if (!target || target.id === prev.activePresetId) {
            return prev;
          }
          setActiveColumnId(target.columns[0]?.id ?? null);
          return {
            ...prev,
            activePresetId: target.id,
            columns: target.columns,
          };
        });
      } else if (action === 'toggle-dnd') {
        const now = Date.now();
        setDndClockTick(now);
        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const isManualActive =
            prev.dndUntil === -1 ||
            (typeof prev.dndUntil === 'number' && prev.dndUntil > now);
          if (isManualActive) {
            return { ...prev, dndUntil: null };
          }
          if (prev.dndSchedule?.enabled) {
            const parseMin = (hhmm: string): number | null => {
              const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
              if (!m) return null;
              const h = Number(m[1]);
              const min = Number(m[2]);
              return h >= 0 && h <= 23 && min >= 0 && min <= 59 ? h * 60 + min : null;
            };
            const s = parseMin(prev.dndSchedule.startTime);
            const e = parseMin(prev.dndSchedule.endTime);
            const dt = new Date(now);
            const cur = dt.getHours() * 60 + dt.getMinutes();
            const inWindow =
              s !== null &&
              e !== null &&
              s !== e &&
              (s < e ? cur >= s && cur < e : cur >= s || cur < e);
            if (inWindow) {
              return {
                ...prev,
                dndUntil: null,
                dndSchedule: { ...prev.dndSchedule, enabled: false },
              };
            }
          }
          return {
            ...prev,
            dndUntil: -1,
          };
        });
      }
    });
    const unsubscribeOpenInAccount = window.desktop?.onOpenUrlInAccount(
      ({ accountId, url }) => {
        const current = latestWorkspaceRef.current;
        const targetAccount = current?.accounts.find((a) => a.id === accountId);
        if (!targetAccount) {
          return;
        }
        const nextColumn = createColumn({
          account: targetAccount,
          viewKind: 'custom',
          url,
          width: 440,
          readOnly: targetAccount.defaultReadOnly,
          compactMode: true,
        });
        const createdColumnId = nextColumn.id;

        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          if (!prev.accounts.some((a) => a.id === accountId)) {
            return prev;
          }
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
          setActiveColumnId(createdColumnId);
          const el = document.querySelector(`[data-column-id="${createdColumnId}"]`);
          el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
        });
      }
    );
    const unsubscribeNotificationClick = window.desktop?.onNotificationClick(
      ({ accountId, kind }) => {
        const current = latestWorkspaceRef.current;
        if (!current) {
          return;
        }
        const accountCols = current.columns.filter((col) => col.accountId === accountId);
        if (accountCols.length === 0) {
          setNotificationHistoryOpen(true);
          return;
        }
        const targetCol =
          (kind === 'dm'
            ? accountCols.find((col) => col.viewKind === 'messages')
            : accountCols.find((col) => col.viewKind === 'notifications')) ??
          accountCols[0];

        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
          const currentHidden = active?.hiddenAccountIds ?? [];
          if (!currentHidden.includes(accountId)) {
            return prev;
          }
          return withUpdatedHiddenAccounts(
            prev,
            currentHidden.filter((id) => id !== accountId)
          );
        });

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
      }
    );
    const unsubscribeMediaGallery = window.desktop?.onOpenMediaGallery((payload) => {
      if (payload && Array.isArray(payload.images) && payload.images.length > 0) {
        setMediaGallery(payload);
      }
    });
    const unsubscribeReadLater = window.desktop?.onAddReadLaterItem((payload) => {
      if (!payload?.url) {
        return;
      }
      addReadLaterItemRef.current(payload);
    });
    return () => {
      window.removeEventListener('beforeunload', flushWorkspaceSave);
      unsubscribeResume?.();
      unsubscribeTray?.();
      unsubscribeAlwaysOnTop?.();
      unsubscribeTrayAction?.();
      unsubscribeOpenInAccount?.();
      unsubscribeNotificationClick?.();
      unsubscribeMediaGallery?.();
      unsubscribeReadLater?.();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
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

  const executeShortcut = useCallback(
    (action: AppShortcutAction) => {
      if (mediaGallery) {
        return;
      }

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
        case 'move-column': {
          const targetCol =
            visibleColumns.find((col) => col.id === activeColumnId) ??
            visibleColumns[0];
          if (targetCol) {
            setWorkspace((prev) => {
              if (!prev) {
                return prev;
              }
              const idx = prev.columns.findIndex((c) => c.id === targetCol.id);
              const nextIdx = idx + action.direction;
              if (idx < 0 || nextIdx < 0 || nextIdx >= prev.columns.length) {
                return prev;
              }
              const nextCols = [...prev.columns];
              const [moved] = nextCols.splice(idx, 1);
              nextCols.splice(nextIdx, 0, moved);
              return withUpdatedColumns(prev, nextCols);
            });
            window.requestAnimationFrame(() => {
              document
                .querySelector(`[data-column-id="${targetCol.id}"]`)
                ?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
            });
          }
          break;
        }
        case 'history-back':
        case 'history-forward': {
          const targetCol =
            visibleColumns.find((col) => col.id === activeColumnId) ??
            visibleColumns[0];
          if (targetCol) {
            const direction = action.type === 'history-back' ? 'back' : 'forward';
            setHistoryNavByColumn((prev) => ({
              ...prev,
              [targetCol.id]: {
                seq: (prev[targetCol.id]?.seq ?? 0) + 1,
                direction,
              },
            }));
          }
          break;
        }
        case 'switch-preset': {
          const allPresets = workspace?.presets ?? [];
          const targetPreset = allPresets[action.index];
          if (targetPreset && targetPreset.id !== workspace?.activePresetId) {
            extendNotifyWarmup(6000);
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    activePresetId: targetPreset.id,
                    columns: targetPreset.columns,
                  }
                : prev
            );
            setActiveColumnId(targetPreset.columns[0]?.id ?? null);
            showToast(`プリセット「${targetPreset.name}」に切り替えました`);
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
      mediaGallery,
      extendNotifyWarmup,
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
    const overflowing = stage.scrollWidth > stage.clientWidth + 8;
    const viewportLeftPct =
      stage.scrollWidth > 0 ? (stage.scrollLeft / stage.scrollWidth) * 100 : 0;
    const viewportWidthPct =
      stage.scrollWidth > 0
        ? Math.min(100, (stage.clientWidth / stage.scrollWidth) * 100)
        : 100;
    setDeckMinimap((prev) =>
      prev.overflowing === overflowing &&
      Math.abs(prev.viewportLeftPct - viewportLeftPct) < 0.4 &&
      Math.abs(prev.viewportWidthPct - viewportWidthPct) < 0.4
        ? prev
        : { overflowing, viewportLeftPct, viewportWidthPct }
    );
  }, []);

  const deckScrollSaveTimerRef = useRef<number | null>(null);
  const minimapDraggedRef = useRef(false);
  const lastRestoredPresetRef = useRef<string | null>(null);
  const activeColumnIdRef = useRef<string | null>(null);
  activeColumnIdRef.current = activeColumnId;

  const persistDeckScrollPosition = useCallback(
    (presetId: string, scrollLeft: number, currentActiveColId: string | null) => {
      if (!presetId) {
        return;
      }
      try {
        const raw = window.localStorage.getItem('multitimeline:deck-scroll-by-preset');
        const map = (raw ? JSON.parse(raw) : {}) as Record<
          string,
          { scrollLeft: number; activeColumnId?: string | null }
        >;
        map[presetId] = {
          scrollLeft: Math.max(0, Math.round(scrollLeft)),
          activeColumnId: currentActiveColId,
        };
        window.localStorage.setItem(
          'multitimeline:deck-scroll-by-preset',
          JSON.stringify(map)
        );
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  useEffect(() => {
    const currentPresetId =
      workspace?.activePresetId ?? workspace?.presets?.[0]?.id ?? '';
    const stage = deckStageRef.current;
    if (!currentPresetId || !stage || !activeColumnId) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistDeckScrollPosition(currentPresetId, stage.scrollLeft, activeColumnId);
    }, 180);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activeColumnId, workspace?.activePresetId, workspace?.presets, persistDeckScrollPosition]);

  useEffect(() => {
    const stage = deckStageRef.current;
    if (!stage) {
      return;
    }
    const currentPresetId =
      workspace?.activePresetId ?? workspace?.presets?.[0]?.id ?? '';
    const handleScroll = () => {
      updateScrollFade();
      if (!currentPresetId) {
        return;
      }
      if (deckScrollSaveTimerRef.current !== null) {
        window.clearTimeout(deckScrollSaveTimerRef.current);
      }
      const nextScrollLeft = stage.scrollLeft;
      deckScrollSaveTimerRef.current = window.setTimeout(() => {
        deckScrollSaveTimerRef.current = null;
        persistDeckScrollPosition(
          currentPresetId,
          nextScrollLeft,
          activeColumnIdRef.current
        );
      }, 150);
    };
    updateScrollFade();
    const observer = new ResizeObserver(() => {
      updateScrollFade();
    });
    observer.observe(stage);
    stage.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      observer.disconnect();
      stage.removeEventListener('scroll', handleScroll);
      if (deckScrollSaveTimerRef.current !== null) {
        window.clearTimeout(deckScrollSaveTimerRef.current);
        deckScrollSaveTimerRef.current = null;
      }
    };
  }, [updateScrollFade, persistDeckScrollPosition, workspace, hiddenAccountIds]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    const currentPresetId =
      workspace.activePresetId ?? workspace.presets?.[0]?.id ?? '';
    if (!currentPresetId || lastRestoredPresetRef.current === currentPresetId) {
      return;
    }
    lastRestoredPresetRef.current = currentPresetId;
    try {
      const raw = window.localStorage.getItem('multitimeline:deck-scroll-by-preset');
      if (!raw) {
        return;
      }
      const map = JSON.parse(raw) as Record<
        string,
        { scrollLeft?: number; activeColumnId?: string | null }
      >;
      const saved = map[currentPresetId];
      if (!saved) {
        return;
      }
      if (
        saved.activeColumnId &&
        workspace.columns.some((c) => c.id === saved.activeColumnId)
      ) {
        setActiveColumnId(saved.activeColumnId);
      }
      if (typeof saved.scrollLeft === 'number' && saved.scrollLeft > 0) {
        const targetLeft = saved.scrollLeft;
        window.requestAnimationFrame(() => {
          const stage = deckStageRef.current;
          if (stage) {
            stage.scrollLeft = targetLeft;
            updateScrollFade();
          }
        });
      }
    } catch {
      // Ignore malformed stored scroll state
    }
  }, [workspace, updateScrollFade]);

  useAppShortcuts(executeShortcut);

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
    const removedIndex = workspace.columns.findIndex((col) => col.id === columnId);
    const removedColumn = removedIndex >= 0 ? workspace.columns[removedIndex] : null;
    const removedAccountName = removedColumn
      ? accountMap.get(removedColumn.accountId)?.name ?? ''
      : '';
    const targetPresetId = workspace.activePresetId;

    setRemovingColumnIds((prev) => [...prev, columnId]);
    window.setTimeout(() => {
      cleanupColumnUnread(columnId);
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

      if (removedColumn) {
        const label = removedAccountName
          ? `${removedAccountName} · ${removedColumn.title}`
          : removedColumn.title;
        showToast(
          `カラム（${label}）を削除しました`,
          {
            label: '元に戻す',
            onClick: () => {
              setWorkspace((prev) => {
                if (!prev) {
                  return prev;
                }
                if (!prev.accounts.some((a) => a.id === removedColumn.accountId)) {
                  return prev;
                }
                const restoreInto = (cols: TimelineColumn[]): TimelineColumn[] => {
                  if (cols.some((c) => c.id === removedColumn.id)) {
                    return cols;
                  }
                  const next = [...cols];
                  const insertAt = Math.min(Math.max(0, removedIndex), next.length);
                  next.splice(insertAt, 0, removedColumn);
                  return next;
                };
                const nextPresets = (prev.presets ?? []).map((preset) =>
                  preset.id === (targetPresetId ?? prev.activePresetId)
                    ? { ...preset, columns: restoreInto(preset.columns) }
                    : preset
                );
                const isSameActivePreset =
                  !targetPresetId || prev.activePresetId === targetPresetId;
                return {
                  ...prev,
                  columns: isSameActivePreset
                    ? restoreInto(prev.columns)
                    : prev.columns,
                  presets: nextPresets,
                };
              });
              setActiveColumnId(removedColumn.id);
              showToast('カラムを元に戻しました');
              window.requestAnimationFrame(() => {
                const el = document.querySelector(
                  `[data-column-id="${removedColumn.id}"]`
                );
                el?.scrollIntoView({
                  behavior: 'smooth',
                  inline: 'center',
                  block: 'nearest',
                });
              });
            },
          },
          'info'
        );
      }
    }, 150);
  };

  const handleToggleUrlBookmark = (payload: {
    url: string;
    label?: string;
    service?: ServiceKind;
  }) => {
    const trimmedUrl = payload.url.trim();
    if (!trimmedUrl) {
      return;
    }
    const existing = (workspace?.urlBookmarks ?? []).find((b) =>
      areSameNormalizedUrl(b.url, trimmedUrl)
    );
    if (existing) {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              urlBookmarks: (prev.urlBookmarks ?? []).filter((b) => b.id !== existing.id),
            }
          : prev
      );
      showToast(`お気に入り URL から削除しました: ${existing.label}`);
      return;
    }

    let fallbackLabel = extractPageHintFromUrl(trimmedUrl) ?? '';
    if (!fallbackLabel) {
      try {
        const parsed = new URL(trimmedUrl);
        fallbackLabel = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname}`;
      } catch {
        fallbackLabel = trimmedUrl;
      }
    }
    const finalLabel = (payload.label?.trim() || fallbackLabel).slice(0, 40);

    const nextBookmark = {
      id: createId('bmk'),
      label: finalLabel,
      url: trimmedUrl,
      ...(payload.service ? { service: payload.service } : {}),
      createdAt: Date.now(),
    };
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            urlBookmarks: [nextBookmark, ...(prev.urlBookmarks ?? [])],
          }
        : prev
    );
    showToast(`お気に入り URL に保存しました: ${finalLabel}`);
  };

  const handleRemoveUrlBookmark = (bookmarkId: string) => {
    const target = (workspace?.urlBookmarks ?? []).find((b) => b.id === bookmarkId);
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            urlBookmarks: (prev.urlBookmarks ?? []).filter((b) => b.id !== bookmarkId),
          }
        : prev
    );
    if (target) {
      showToast(`お気に入り URL から削除しました: ${target.label}`);
    }
  };

  const handleAddColumn = (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    rssFeedUrl?: string;
    customLabel?: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => {
    const account = accountMap.get(payload.accountId);
    if (!account) {
      return;
    }
    const baseColumn = createColumn({
      account,
      viewKind: payload.viewKind,
      customLabel: payload.customLabel,
      url: payload.customUrl,
      width: payload.width,
      readOnly: payload.readOnly,
      compactMode: payload.compactMode,
    });
    const nextColumn: TimelineColumn = payload.rssFeedUrl
      ? {
          ...baseColumn,
          title: 'RSS',
          url: payload.rssFeedUrl,
          rssFeedUrl: payload.rssFeedUrl,
        }
      : baseColumn;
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
    resetAllUnread(false);
  };

  const handleSelectPreset = (presetId: string) => {
    if (presetId === activePresetId) {
      return;
    }
    extendNotifyWarmup(8000);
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

  const handleDeleteAccount = async (accountId: string) => {
    const target = accountMap.get(accountId);
    if (workspace) {
      await saveWorkspaceState(workspace).catch(() => {});
    }
    if (target && window.desktop) {
      void window.desktop.clearAccountSession(target.partition).catch(() => {});
    }
    cleanupAccountUnread(accountId);
    removeAccountHistory(accountId);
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

  const handleOpenAccountLoginWindow = async (
    account: AccountProfile,
    overrideUrl?: string
  ) => {
    if (!window.desktop) {
      return;
    }
    const service = getAccountService(account);
    const targetUrl =
      overrideUrl || normalizeInstanceOrigin(service, account.instanceUrl);
    try {
      await window.desktop.openAccountLoginWindow({
        partition: account.partition,
        accountName: account.name,
        service,
        url: targetUrl,
      });
      setReloadSignalByAccount((prev) => ({
        ...prev,
        [account.id]: (prev[account.id] ?? 0) + 1,
      }));
      showToast(`${account.name} のカラムを再読み込みしました`);
    } catch {
      showToast('ログインウィンドウを開けませんでした');
    }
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
    syncAccountHistoryMeta(accountId, trimmed, patch.color);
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

  const handleSelectNotificationHistoryEntry = (
    entry: NotificationHistoryEntry,
    options?: { keepOpen?: boolean }
  ) => {
    markHistoryEntryRead(entry.id);
    if (!options?.keepOpen) {
      setNotificationHistoryOpen(false);
    }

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
    for (const account of workspace.accounts) {
      handleMarkAccountRead(account.id, 'notifications');
      handleMarkAccountRead(account.id, 'dm');
    }
    markAllHistoryRead();
    showToast('すべての通知・DMを既読にしました');
  };

  const handleClearNotificationHistory = () => {
    clearAllHistory();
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
    resetAllUnread(true);
    setActiveColumnId(null);
    setWorkspace(normalized);
    if (window.desktop) {
      void window.desktop
        .setMinimizeToTray(Boolean(normalized.minimizeToTray))
        .catch(() => {});
    }
    return true;
  };

  const handleExportEncryptedWorkspace = async (
    password: string
  ): Promise<boolean> => {
    if (!window.desktop) {
      return false;
    }
    return window.desktop.exportEncryptedWorkspace(workspace, password);
  };

  const handleImportEncryptedWorkspace = async (
    password: string
  ): Promise<boolean> => {
    if (!window.desktop) {
      return false;
    }
    const imported = await window.desktop.importEncryptedWorkspace(password);
    if (!imported) {
      return false;
    }
    const normalized = normalizeWorkspaceState(imported);
    resetAllUnread(true);
    setActiveColumnId(null);
    setWorkspace(normalized);
    void window.desktop
      .setMinimizeToTray(Boolean(normalized.minimizeToTray))
      .catch(() => {});
    return true;
  };

  const handleRestoreWorkspaceBackup = async (backupId: string): Promise<boolean> => {
    if (!window.desktop) {
      return false;
    }
    const restored = await window.desktop.restoreWorkspaceBackup(backupId);
    if (!restored) {
      return false;
    }
    const normalized = normalizeWorkspaceState(restored);
    resetAllUnread(true);
    setActiveColumnId(null);
    setWorkspace(normalized);
    void window.desktop
      .setMinimizeToTray(Boolean(normalized.minimizeToTray))
      .catch(() => {});
    showToast('自動バックアップから設定を復元しました');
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
          dismissToast();
        },
      });
    } else {
      showToast(`テーマ: ${THEME_META[nextTheme].label}`);
    }
  };

  const handleSelectTheme = (nextTheme: ThemeMode) => {
    applyThemeChange(nextTheme);
  };

  const handleToggleAlwaysOnTop = () => {
    const next = !Boolean(workspace.alwaysOnTop);
    setWorkspace((prev) => (prev ? { ...prev, alwaysOnTop: next } : prev));
    showToast(
      next ? '常に最前面に表示をオンにしました' : '常に最前面に表示をオフにしました'
    );
  };

  const handleToggleTheme = () => {
    const order: ThemeMode[] = ['dark', 'slate', 'light', 'paper', 'system'];
    const idx = order.indexOf(workspace.theme);
    const nextTheme = order[(idx + 1) % order.length];
    applyThemeChange(nextTheme);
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
        readLaterCount={(workspace.readLaterItems ?? []).length}
        readLaterOpen={readLaterOpen}
        onToggleReadLater={() => setReadLaterOpen((prev) => !prev)}
        onOpenNotificationHistory={() =>
          setNotificationHistoryOpen((prev) => !prev)
        }
        onMarkAllRead={handleMarkAllNotificationHistoryRead}
        dndUntil={dndUntil}
        dndActive={dndActive}
        onSetDnd={(mode) => {
          const now = Date.now();
          let nextUntil: number | null = null;
          let toastMsg = 'おやすみモードを解除しました';
          if (mode === '30m') {
            nextUntil = now + 30 * 60 * 1000;
            toastMsg = 'おやすみモードをオンにしました（30分間）';
          } else if (mode === '60m') {
            nextUntil = now + 60 * 60 * 1000;
            toastMsg = 'おやすみモードをオンにしました（1時間）';
          } else if (mode === 'manual') {
            nextUntil = -1;
            toastMsg = 'おやすみモードをオンにしました（手動解除まで）';
          }
          setDndClockTick(now);
          setWorkspace((prev) => (prev ? { ...prev, dndUntil: nextUntil } : prev));
          showToast(toastMsg);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcutsHelp={() => setShortcutsOpen(true)}
        onToggleMinimizeToTray={handleToggleMinimizeToTray}
        alwaysOnTop={Boolean(workspace.alwaysOnTop)}
        onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
        onToggleTheme={handleToggleTheme}
      />

      {isOffline && (
        <div className="offline-banner" role="status" aria-live="polite">
          <WifiOff size={13} strokeWidth={1.85} className="offline-banner-icon" />
          <span>
            オフライン状態です — ネットワーク復帰時にエラー状態のカラムを自動で再読み込みします
          </span>
          <button
            type="button"
            className="offline-reconnect-btn"
            onClick={() => setReloadSignal((n) => n + 1)}
          >
            今すぐ再接続
          </button>
        </div>
      )}

      {isNarrowWindow && visibleColumns.length > 1 && (
        <nav
          className="narrow-column-tabs"
          aria-label="カラム切替タブ"
          onWheel={(event) => {
            if (Math.abs(event.deltaY) < 4 && Math.abs(event.deltaX) < 4) {
              return;
            }
            event.preventDefault();
            const direction = (event.deltaY !== 0 ? event.deltaY : event.deltaX) > 0 ? 1 : -1;
            const currentIdx = Math.max(
              0,
              visibleColumns.findIndex((c) => c.id === activeColumnId)
            );
            const nextIdx =
              (currentIdx + direction + visibleColumns.length) % visibleColumns.length;
            const nextCol = visibleColumns[nextIdx];
            if (nextCol) {
              setActiveColumnId(nextCol.id);
            }
          }}
        >
          {visibleColumns.map((col) => {
            const acct = accountMap.get(col.accountId);
            const svc = getAccountService(acct);
            const accent = acct
              ? (ACCENT_COLORS[acct.color] ?? ACCENT_COLORS.cobalt)
              : ACCENT_COLORS.cobalt;
            const selectedId = visibleColumns.some((c) => c.id === activeColumnId)
              ? activeColumnId
              : visibleColumns[0]?.id;
            const isTabActive = col.id === selectedId;
            const unread = acct ? unreadByAccount[acct.id] : undefined;
            const unreadTotal = (unread?.notifications ?? 0) + (unread?.dm ?? 0);
            return (
              <button
                key={col.id}
                type="button"
                className="narrow-column-tab"
                data-active={isTabActive}
                style={{ '--tab-accent': accent.hex } as React.CSSProperties}
                onClick={() => setActiveColumnId(col.id)}
                title={`${acct?.name ?? ''} · ${col.customLabel || col.title}`}
              >
                <span
                  className="color-dot"
                  style={{ backgroundColor: accent.hex }}
                />
                <ServiceGlyph service={svc} size={11} />
                <span className="narrow-column-tab-label">
                  {col.customLabel || col.title}
                </span>
                {unreadTotal > 0 && (
                  <span className="narrow-column-tab-unread">
                    {unreadTotal > 99 ? '99+' : unreadTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      <div
        className="deck-viewport"
        data-url-drop={externalUrlDropActive}
        data-narrow-tabs={isNarrowWindow && visibleColumns.length > 1}
        onDragOver={(event) => {
          if (draggingColumnId) {
            return;
          }
          const types = Array.from(event.dataTransfer.types);
          if (
            types.includes('text/uri-list') ||
            types.includes('text/plain') ||
            types.includes('Files')
          ) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            if (!externalUrlDropActive) {
              setExternalUrlDropActive(true);
            }
          }
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setExternalUrlDropActive(false);
          }
        }}
        onDrop={(event) => {
          setExternalUrlDropActive(false);
          if (draggingColumnId) {
            return;
          }
          const droppedUrl = extractDroppedUrl(event.dataTransfer);
          if (!droppedUrl) {
            const plainText = event.dataTransfer.getData('text/plain').trim();
            const droppedFiles = Array.from(event.dataTransfer.files ?? []);
            const imageNames = droppedFiles
              .filter((f) => f.type.startsWith('image/'))
              .map((f) => f.name);
            if (plainText || imageNames.length > 0) {
              event.preventDefault();
              const draft = plainText || imageNames.map((n) => `[画像: ${n}]`).join(' ');
              setPendingQuickPostDraft(draft);
              setQuickPostOpen(true);
              showToast(
                imageNames.length > 0
                  ? 'ドロップした画像メモをクイックポストへ開きました'
                  : 'ドロップしたテキストをクイックポストへ読み込みました'
              );
            }
            return;
          }
          event.preventDefault();
          const matchedAccount = findMatchingAccountForUrl(
            droppedUrl,
            workspace.accounts
          );
          if (!matchedAccount) {
            showToast('対応する登録アカウントが見つかりませんでした（URL を確認してください）');
            return;
          }
          const nextColumn = createColumn({
            account: matchedAccount,
            viewKind: 'custom',
            url: droppedUrl,
            width: 440,
            readOnly: matchedAccount.defaultReadOnly,
            compactMode: true,
          });
          let insertTargetColumnId: string | null = null;
          let insertEdge: 'left' | 'right' = 'right';
          const dropTargetEl = document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest('[data-column-id]') as HTMLElement | null;
          if (dropTargetEl) {
            const colId = dropTargetEl.getAttribute('data-column-id');
            if (colId) {
              insertTargetColumnId = colId;
              const rect = dropTargetEl.getBoundingClientRect();
              insertEdge =
                event.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
            }
          }
          setWorkspace((prev) => {
            if (!prev) {
              return prev;
            }
            const active = (prev.presets ?? []).find(
              (p) => p.id === prev.activePresetId
            );
            const currentHidden = active?.hiddenAccountIds ?? [];
            const nextCols = [...prev.columns];
            if (insertTargetColumnId) {
              const targetIdx = nextCols.findIndex((c) => c.id === insertTargetColumnId);
              if (targetIdx >= 0) {
                nextCols.splice(
                  insertEdge === 'left' ? targetIdx : targetIdx + 1,
                  0,
                  nextColumn
                );
              } else {
                nextCols.push(nextColumn);
              }
            } else {
              nextCols.push(nextColumn);
            }
            const nextWithCol = withUpdatedColumns(prev, nextCols);
            return currentHidden.includes(matchedAccount.id)
              ? withUpdatedHiddenAccounts(
                  nextWithCol,
                  currentHidden.filter((id) => id !== matchedAccount.id)
                )
              : nextWithCol;
          });
          showToast(`${matchedAccount.name} でドロップした URL を開きました`);
          window.requestAnimationFrame(() => {
            setActiveColumnId(nextColumn.id);
            const el = document.querySelector(`[data-column-id="${nextColumn.id}"]`);
            el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
          });
        }}
      >
        {externalUrlDropActive && (
          <div className="deck-url-drop-banner" aria-live="polite">
            URL は新規カラムで開く / テキスト・画像はクイックポストへ流し込む
          </div>
        )}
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
          data-preset-switching={presetSwitching}
        >
        {visibleColumns.length === 0 && (
          <div className="deck-empty">
            <div className="empty-quickstart-card">
              <div className="empty-quickstart-header">
                <svg
                  className="empty-deck-monogram"
                  width="44"
                  height="44"
                  viewBox="0 0 44 44"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="2"
                    y="2"
                    width="40"
                    height="40"
                    rx="11"
                    fill="currentColor"
                    fillOpacity="0.07"
                    stroke="currentColor"
                    strokeOpacity="0.18"
                  />
                  <rect x="10" y="12" width="5" height="20" rx="2" fill="#60A5FA" />
                  <rect x="19.5" y="16" width="5" height="16" rx="2" fill="#34D399" />
                  <rect x="29" y="12" width="5" height="20" rx="2" fill="#A78BFA" />
                </svg>
                <div>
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

                {workspace.columns.length === 0 && workspace.accounts.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="empty-action-row"
                      onClick={() => {
                        const starterCols = workspace.accounts.map((account) =>
                          createColumn({
                            account,
                            viewKind: 'home',
                            width: 440,
                            readOnly: account.defaultReadOnly,
                            compactMode: true,
                          })
                        );
                        setWorkspace((prev) =>
                          prev ? withUpdatedColumns(prev, starterCols) : prev
                        );
                        showToast(
                          `全アカウントのホーム（${starterCols.length} カラム）を一括展開しました`
                        );
                      }}
                    >
                      <span className="empty-action-label">
                        <Columns3 size={14} strokeWidth={1.75} />
                        <span>
                          全アカウントのホームを一括展開（{workspace.accounts.length} カラム）
                        </span>
                      </span>
                      <span className="mono-value">スターター</span>
                    </button>
                    <button
                      type="button"
                      className="empty-action-row"
                      onClick={() => {
                        const primaryAcc = workspace.accounts[0];
                        const presetCols = (['home', 'notifications', 'search'] as const).map(
                          (kind) =>
                            createColumn({
                              account: primaryAcc,
                              viewKind: kind,
                              width: 420,
                              readOnly: primaryAcc.defaultReadOnly,
                              compactMode: true,
                            })
                        );
                        setWorkspace((prev) =>
                          prev ? withUpdatedColumns(prev, presetCols) : prev
                        );
                        showToast(
                          `${primaryAcc.name} のおすすめ構成（ホーム・通知・検索）を展開しました`
                        );
                      }}
                    >
                      <span className="empty-action-label">
                        <Search size={14} strokeWidth={1.75} />
                        <span>
                          おすすめ初期構成を展開（ホーム＋通知＋検索の 3 カラム）
                        </span>
                      </span>
                      <span className="mono-value">おすすめ</span>
                    </button>
                  </>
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
                    <span>アカウント管理（X / Bluesky / Threads / Mastodon / Misskey / Instagram / Reddit / Tumblr）</span>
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
              alertKeywords={workspace.alertKeywords ?? []}
              urlBookmarks={workspace.urlBookmarks ?? []}
              resolvedTheme={resolvedTheme}
              webviewFontPreset={workspace.webviewFontPreset ?? 'default'}
              unifyBackgroundTheme={workspace.unifyBackgroundTheme !== false}
              index={visibleIndex >= 0 ? visibleIndex : 0}
              totalCount={visibleColumns.length}
              isHidden={isHidden}
              sleepWhenHidden={Boolean(workspace.sleepHiddenColumns)}
              xPassiveRefreshOnly={Boolean(workspace.xPassiveRefreshOnly)}
              isActive={
                isNarrowWindow && visibleColumns.length > 1
                  ? (visibleColumns.some((c) => c.id === activeColumnId)
                      ? activeColumnId
                      : visibleColumns[0]?.id) === column.id
                  : activeColumnId === column.id
              }
              isHighlighted={highlightedColumnId === column.id}
              isRemoving={removingColumnIds.includes(column.id)}
              isDragging={draggingColumnId === column.id}
              dropEdge={
                Boolean(draggingColumnId) &&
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
              historyNavSignal={historyNavByColumn[column.id]}
              onFocusColumn={setActiveColumnId}
              onUpdateColumn={handleUpdateColumn}
              onDuplicateColumn={handleDuplicateColumn}
              onToggleUrlBookmark={handleToggleUrlBookmark}
              onRemoveUrlBookmark={handleRemoveUrlBookmark}
              onOpenLoginWindow={(acc, url) => void handleOpenAccountLoginWindow(acc, url)}
              onMoveColumn={handleMoveColumn}
              onRemoveColumn={handleRemoveColumn}
              onResizeStateChange={setIsAnyResizing}
              onReportUnreadCounts={handleReportUnreadCounts}
              onReportNotificationItems={handleReportNotificationItems}
              onMarkAccountRead={handleMarkAccountRead}
              onExtendNotifyWarmup={() => extendNotifyWarmup(8000)}
              onReportLoadTiming={(columnId, loadMs) => {
                setLoadTimingByColumn((prev) => ({
                  ...prev,
                  [columnId]: { loadMs, updatedAt: Date.now() },
                }));
              }}
              onKeywordAlert={({ account: alertAcc, keyword, snippet }) => {
                const title = `キーワード検知「${keyword}」(${alertAcc.name})`;
                const body = snippet || `「${keyword}」を含む新着ポストを検知しました`;
                appendNotificationHistory([
                  {
                    id: `kw-${alertAcc.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    accountId: alertAcc.id,
                    accountName: alertAcc.name,
                    accountColor: alertAcc.color,
                    service: getAccountService(alertAcc),
                    kind: 'notifications',
                    category: 'other',
                    title,
                    body,
                    timestamp: Date.now(),
                    read: false,
                  },
                ]);
                if (dndActive) {
                  return;
                }
                const alertSound = notificationPreferences.alertSoundPreset ?? 'chime';
                const useCustomSound =
                  alertSound !== 'default' && alertSound !== 'none';
                if (useCustomSound && !notificationPreferences.silentNotifications) {
                  playNotificationSound(alertSound);
                }
                if (window.desktop) {
                  void window.desktop
                    .showNotification({
                      title,
                      body,
                      silent:
                        notificationPreferences.silentNotifications ||
                        alertSound === 'none' ||
                        useCustomSound,
                      accountId: alertAcc.id,
                      kind: 'notifications',
                    })
                    .catch(() => {});
                }
              }}
              onSaveReadLater={(item) => {
                addReadLaterItem({
                  url: item.url,
                  title: item.title,
                  snippet: item.snippet,
                });
              }}
              onDragStartColumn={setDraggingColumnId}
              onDragOverColumn={(columnId, edge) => {
                if (!draggingColumnId) {
                  return;
                }
                setDropTarget((prev) =>
                  prev && prev.columnId === columnId && prev.edge === edge
                    ? prev
                    : { columnId, edge }
                );
              }}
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

      {deckMinimap.overflowing && visibleColumns.length > 1 && (
        <div className="deck-minimap" role="navigation" aria-label="カラム位置ミニマップ">
          <div
            className="deck-minimap-track"
            onPointerDown={(event) => {
              const track = event.currentTarget;
              const stage = deckStageRef.current;
              if (!stage || event.button !== 0) {
                return;
              }
              const startX = event.clientX;
              minimapDraggedRef.current = false;
              const scrollToPointer = (clientX: number) => {
                const rect = track.getBoundingClientRect();
                if (rect.width <= 0) {
                  return;
                }
                const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
                const maxScroll = Math.max(0, stage.scrollWidth - stage.clientWidth);
                stage.scrollLeft = ratio * maxScroll;
              };
              const onMove = (moveEvent: PointerEvent) => {
                if (Math.abs(moveEvent.clientX - startX) >= 4) {
                  minimapDraggedRef.current = true;
                  scrollToPointer(moveEvent.clientX);
                }
              };
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                if (minimapDraggedRef.current) {
                  window.setTimeout(() => {
                    minimapDraggedRef.current = false;
                  }, 0);
                }
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
              window.addEventListener('pointercancel', onUp);
            }}
          >
            {visibleColumns.map((col) => {
              const acct = accountMap.get(col.accountId);
              const accent = acct
                ? (ACCENT_COLORS[acct.color] ?? ACCENT_COLORS.cobalt)
                : ACCENT_COLORS.cobalt;
              const isSelected = activeColumnId === col.id;
              const unread = unreadByAccount[col.accountId];
              const unreadTotal = (unread?.notifications ?? 0) + (unread?.dm ?? 0);
              const serviceLabel = acct
                ? SERVICE_META[getAccountService(acct)].shortLabel
                : '';
              const tooltipLabel = `${serviceLabel ? `[${serviceLabel}] ` : ''}${acct?.name ?? ''} · ${col.customLabel || col.title}${unreadTotal > 0 ? ` (未読 ${unreadTotal})` : ''}`;
              return (
                <button
                  key={col.id}
                  type="button"
                  className="deck-minimap-seg"
                  data-active={isSelected}
                  data-has-unread={unreadTotal > 0}
                  data-tooltip={tooltipLabel}
                  style={{
                    flexGrow: col.width,
                    '--minimap-accent': accent.hex,
                  } as React.CSSProperties}
                  onClick={() => {
                    if (minimapDraggedRef.current) {
                      return;
                    }
                    setActiveColumnId(col.id);
                    const el = document.querySelector(`[data-column-id="${col.id}"]`);
                    el?.scrollIntoView({
                      behavior: 'smooth',
                      inline: 'center',
                      block: 'nearest',
                    });
                  }}
                  title={tooltipLabel}
                  aria-label={`${acct?.name ?? ''} ${col.customLabel || col.title} へ移動`}
                />
              );
            })}
            <span
              className="deck-minimap-viewport"
              style={{
                left: `${deckMinimap.viewportLeftPct}%`,
                width: `${deckMinimap.viewportWidthPct}%`,
              }}
              aria-hidden="true"
            />
          </div>
        </div>
      )}

      {isAnyResizing && <div className="resize-overlay-shield" />}

      <Suspense fallback={null}>
      {addColumnOpen && (
      <AddColumnDialog
        open={addColumnOpen}
        accounts={workspace.accounts}
        urlBookmarks={workspace.urlBookmarks ?? []}
        defaultAccountId={
          workspace.accounts.find((a) => !hiddenAccountIds.includes(a.id))?.id ?? null
        }
        onClose={() => setAddColumnOpen(false)}
        onRemoveBookmark={handleRemoveUrlBookmark}
        onSubmit={handleAddColumn}
      />
      )}

      {accountManagerOpen && (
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
        onOpenLoginWindow={(acc) => handleOpenAccountLoginWindow(acc)}
        onResetSession={handleResetSession}
        onDeleteAccount={(id) => void handleDeleteAccount(id)}
      />
      )}

      {presetManagerOpen && (
      <PresetManagerDialog
        open={presetManagerOpen}
        presets={presets}
        activePresetId={activePresetId}
        onClose={() => setPresetManagerOpen(false)}
        onSelectPreset={handleSelectPreset}
        onCreatePreset={handleCreatePreset}
        onRenamePreset={handleRenamePreset}
        onDuplicatePreset={handleDuplicatePreset}
        onMovePreset={(presetId, direction) => {
          setWorkspace((prev) => {
            if (!prev || !Array.isArray(prev.presets)) {
              return prev;
            }
            const idx = prev.presets.findIndex((p) => p.id === presetId);
            const targetIdx = idx + direction;
            if (idx < 0 || targetIdx < 0 || targetIdx >= prev.presets.length) {
              return prev;
            }
            const nextPresets = [...prev.presets];
            const [moved] = nextPresets.splice(idx, 1);
            nextPresets.splice(targetIdx, 0, moved);
            return { ...prev, presets: nextPresets };
          });
        }}
        onDeletePreset={handleDeletePreset}
      />
      )}

      {quickPostOpen && (
      <QuickPostDialog
        open={quickPostOpen}
        accounts={workspace.accounts}
        initialDraft={pendingQuickPostDraft}
        onClearInitialDraft={() => setPendingQuickPostDraft(null)}
        onClose={() => setQuickPostOpen(false)}
        onLaunchCompose={handleLaunchCompose}
      />
      )}

      {crossSearchOpen && (
      <CrossSearchDialog
        open={crossSearchOpen}
        accounts={workspace.accounts}
        onClose={() => setCrossSearchOpen(false)}
        onSubmit={handleCrossSearchSubmit}
      />
      )}

      {settingsOpen && (
      <SettingsDialog
        open={settingsOpen}
        theme={workspace.theme}
        webviewFontPreset={workspace.webviewFontPreset ?? 'default'}
        minimizeToTray={Boolean(workspace.minimizeToTray)}
        unifyBackgroundTheme={workspace.unifyBackgroundTheme !== false}
        quietColumnHeaders={Boolean(workspace.quietColumnHeaders)}
        sleepHiddenColumns={Boolean(workspace.sleepHiddenColumns)}
        xPassiveRefreshOnly={Boolean(workspace.xPassiveRefreshOnly)}
        memoryLimitMB={workspace.memoryLimitMB ?? 0}
        autoCleanCacheLimitMB={workspace.autoCleanCacheLimitMB ?? 0}
        dndSchedule={
          workspace.dndSchedule ?? {
            enabled: false,
            startTime: '23:00',
            endTime: '08:00',
          }
        }
        mutedKeywords={workspace.mutedKeywords ?? []}
        alertKeywords={workspace.alertKeywords ?? []}
        notificationPreferences={notificationPreferences}
        onClose={() => setSettingsOpen(false)}
        onSelectTheme={handleSelectTheme}
        onSelectWebViewFontPreset={(preset) => {
          setWorkspace((prev) =>
            prev ? { ...prev, webviewFontPreset: preset } : prev
          );
          showToast('タイムラインの統一フォントを変更しました');
        }}
        onFitColumnsToViewport={() => {
          const stageWidth = deckStageRef.current?.clientWidth ?? window.innerWidth;
          const visibleCount = Math.max(1, visibleColumns.length);
          const fitWidth = Math.min(
            760,
            Math.max(320, Math.floor(stageWidth / visibleCount))
          );
          const visibleIds = new Set(visibleColumns.map((c) => c.id));
          setWorkspace((prev) =>
            prev
              ? withUpdatedColumns(
                  prev,
                  prev.columns.map((col) =>
                    visibleIds.has(col.id) ? { ...col, width: fitWidth } : col
                  )
                )
              : prev
          );
          showToast(`表示中の ${visibleCount} カラムを ${fitWidth}px に均等フィットしました`);
        }}
        onUniformColumnWidth={(width) => {
          const clamped = Math.min(760, Math.max(320, width));
          setWorkspace((prev) =>
            prev
              ? withUpdatedColumns(
                  prev,
                  prev.columns.map((col) => ({ ...col, width: clamped }))
                )
              : prev
          );
          showToast(`全カラムの幅を ${clamped}px に揃えました`);
        }}
        onApplyZoomAllColumns={(zoomFactor) => {
          const clamped = Math.min(1.3, Math.max(0.75, zoomFactor));
          setWorkspace((prev) =>
            prev
              ? withUpdatedColumns(
                  prev,
                  prev.columns.map((col) => ({ ...col, zoomFactor: clamped }))
                )
              : prev
          );
          showToast(`全カラムのズーム倍率を ${Math.round(clamped * 100)}% に統一しました`);
        }}
        onToggleMinimizeToTray={handleToggleMinimizeToTray}
        onToggleUnifyBackgroundTheme={handleToggleUnifyBackgroundTheme}
        onToggleQuietColumnHeaders={handleToggleQuietColumnHeaders}
        onToggleSleepHiddenColumns={() => {
          const next = !Boolean(workspace.sleepHiddenColumns);
          setWorkspace((prev) =>
            prev ? { ...prev, sleepHiddenColumns: next } : prev
          );
          showToast(
            next
              ? '非表示カラムの省メモリ休止をオンにしました'
              : '非表示カラムの省メモリ休止をオフにしました'
          );
        }}
        onToggleXPassiveRefreshOnly={() => {
          const next = !Boolean(workspace.xPassiveRefreshOnly);
          setWorkspace((prev) =>
            prev ? { ...prev, xPassiveRefreshOnly: next } : prev
          );
          showToast(
            next
              ? 'X の自動更新を「新着バナー待機のみ」に切り替えました'
              : 'X の自動更新を通常ソフト更新へ戻しました'
          );
        }}
        onChangeMemoryLimitMB={(limitMB) => {
          setWorkspace((prev) =>
            prev ? { ...prev, memoryLimitMB: limitMB } : prev
          );
          showToast(
            limitMB > 0
              ? `WebView メモリ上限ガードを ${(limitMB / 1024).toFixed(1)} GB に設定しました`
              : 'WebView メモリ上限ガードをオフにしました'
          );
        }}
        onChangeAutoCleanCacheLimitMB={(limitMB) => {
          setWorkspace((prev) =>
            prev ? { ...prev, autoCleanCacheLimitMB: limitMB } : prev
          );
          showToast(
            limitMB > 0
              ? `起動時キャッシュ自動クリーン上限を ${limitMB} MB に設定しました`
              : '起動時キャッシュ自動クリーンをオフにしました'
          );
        }}
        onUpdateDndSchedule={(schedule: DndSchedule) => {
          setWorkspace((prev) =>
            prev ? { ...prev, dndSchedule: schedule } : prev
          );
        }}
        onUpdateMutedKeywords={handleUpdateMutedKeywords}
        onUpdateAlertKeywords={(keywords) => {
          setWorkspace((prev) =>
            prev ? { ...prev, alertKeywords: keywords } : prev
          );
          showToast(
            keywords.length > 0
              ? `キーワードアラートを ${keywords.length} 件更新しました`
              : 'キーワードアラートをクリアしました'
          );
        }}
        onUpdateNotificationPreferences={handleUpdateNotificationPreferences}
        onExportWorkspace={handleExportWorkspace}
        onImportWorkspace={handleImportWorkspace}
        onExportEncryptedWorkspace={handleExportEncryptedWorkspace}
        onImportEncryptedWorkspace={handleImportEncryptedWorkspace}
        onRestoreBackup={handleRestoreWorkspaceBackup}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        startupMs={startupMs}
        accountCount={workspace.accounts.length}
        columnCount={workspace.columns.length}
        columnLoadMetrics={workspace.columns
          .filter((col) => Boolean(loadTimingByColumn[col.id]))
          .map((col) => {
            const acct = accountMap.get(col.accountId);
            const timing = loadTimingByColumn[col.id];
            return {
              columnId: col.id,
              label: `${acct?.name ?? ''} · ${col.customLabel || col.title}`,
              service: getAccountService(acct),
              loadMs: timing.loadMs,
              updatedAt: timing.updatedAt,
            };
          })}
        onCheckUpdate={() => handleCheckUpdate(true)}
        onOpenUpdateRelease={handleOpenUpdateRelease}
      />
      )}

      {shortcutsOpen && (
      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      )}

      {notificationHistoryOpen && (
      <NotificationHistoryDrawer
        open={notificationHistoryOpen}
        entries={notificationHistory}
        accounts={workspace.accounts}
        onClose={() => setNotificationHistoryOpen(false)}
        onSelectEntry={handleSelectNotificationHistoryEntry}
        onMarkAllRead={handleMarkAllNotificationHistoryRead}
        onClearHistory={handleClearNotificationHistory}
      />
      )}

      {readLaterOpen && (
      <ReadLaterDrawer
        open={readLaterOpen}
        items={workspace.readLaterItems ?? []}
        onClose={() => setReadLaterOpen(false)}
        onAddManual={(url, note) => {
          addReadLaterItem({
            url,
            title: extractPageHintFromUrl(url) || url,
            note: note || undefined,
          });
        }}
        onUpdateNote={(id, note) => {
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  readLaterItems: (prev.readLaterItems ?? []).map((item) =>
                    item.id === id ? { ...item, note } : item
                  ),
                }
              : prev
          );
        }}
        onRemoveItem={(id) => {
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  readLaterItems: (prev.readLaterItems ?? []).filter(
                    (item) => item.id !== id
                  ),
                }
              : prev
          );
        }}
        onOpenInColumn={(item) => {
          const matched = findMatchingAccountForUrl(item.url, workspace.accounts);
          if (!matched) {
            if (window.desktop) {
              void window.desktop.openExternal(item.url);
            } else {
              window.open(item.url, '_blank', 'noopener,noreferrer');
            }
            return;
          }
          const nextCol = createColumn({
            account: matched,
            viewKind: 'custom',
            url: item.url,
            width: 440,
            readOnly: matched.defaultReadOnly,
            compactMode: true,
          });
          setWorkspace((prev) => {
            if (!prev) {
              return prev;
            }
            const currentHidden =
              (prev.presets ?? []).find((p) => p.id === prev.activePresetId)
                ?.hiddenAccountIds ?? [];
            const unhidden = currentHidden.includes(matched.id)
              ? withUpdatedHiddenAccounts(
                  prev,
                  currentHidden.filter((id) => id !== matched.id)
                )
              : prev;
            return withUpdatedColumns(unhidden, [...unhidden.columns, nextCol]);
          });
          setReadLaterOpen(false);
          window.requestAnimationFrame(() => {
            setActiveColumnId(nextCol.id);
            document
              .querySelector(`[data-column-id="${nextCol.id}"]`)
              ?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
          });
        }}
        onOpenExternal={(url) => {
          if (window.desktop) {
            void window.desktop.openExternal(url);
          } else {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        }}
        onCopyUrl={(url) => {
          void navigator.clipboard
            .writeText(url)
            .then(() => showToast('URL をコピーしました'))
            .catch(() => {});
        }}
      />
      )}

      {mediaGallery && (
      <MediaGalleryOverlay
        gallery={mediaGallery}
        onClose={() => setMediaGallery(null)}
        onNotify={(message) => showToast(message)}
      />
      )}
      </Suspense>

      <div
        className="status-toast"
        data-visible={Boolean(toastState)}
        data-interactive={Boolean(toastState?.actionLabel)}
        data-tone={toastState?.tone ?? 'info'}
        role="status"
        aria-live="polite"
        onClick={(event) => {
          if ((event.target as HTMLElement | null)?.closest('button')) {
            return;
          }
          dismissToast();
        }}
        title="クリックして閉じる"
      >
        {toastState && (
          <span className="status-toast-icon" aria-hidden="true">
            {toastState.tone === 'warning' ? (
              <AlertTriangle size={13} strokeWidth={2} />
            ) : toastState.tone === 'success' ? (
              <CheckCircle2 size={13} strokeWidth={2} />
            ) : (
              <Info size={13} strokeWidth={2} />
            )}
          </span>
        )}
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
        {toastState && (
          <span
            key={toastState.id}
            className="status-toast-progress"
            style={{ animationDuration: `${toastState.durationMs}ms` }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
