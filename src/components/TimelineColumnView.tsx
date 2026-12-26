import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpToLine,
  Bell,
  ChevronLeft,
  CornerUpLeft,
  Expand,
  GripVertical,
  Lock,
  LockOpen,
  Mail,
  Minimize2,
  Maximize2,
  RefreshCw,
  Shrink,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type {
  AccountProfile,
  ColumnViewKind,
  NotificationFeedItem,
  ResolvedTheme,
  ServiceKind,
  TimelineColumn,
  UnreadCounts,
  UrlBookmark,
  WebViewFontPreset,
} from '../../shared/types';
import {
  ACCENT_COLORS,
  clampColumnZoom,
  COLUMN_ZOOM_STEP,
  getAccountService,
  getServiceViewPresets,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';
import type { ElectronWebViewElement } from '../types/webview';
import {
  buildCleanFilterScript,
  buildDetectPagePolarityScript,
  buildMediaLightboxWatchScript,
  buildReadOnlyKeyGuardScript,
  CAN_SAFE_AUTO_REFRESH_SCRIPT,
  getCompactModeCss,
  getForcedSurfaceCss,
  getReadOnlyLockCss,
  getReadUnreadCountsScript,
  getUnifiedSurfaceCss,
  getWebViewFontCss,
  READ_NOTIFICATION_ITEMS_SCRIPT,
  SCROLL_TO_TOP_SCRIPT,
  TRY_BLUESKY_SOFT_REFRESH_SCRIPT,
  TRY_FEDIVERSE_SOFT_REFRESH_SCRIPT,
  TRY_X_BANNER_ONLY_REFRESH_SCRIPT,
  TRY_X_SOFT_REFRESH_SCRIPT,
  X_VIEW_COUNT_ENHANCER_SCRIPT,
} from '../lib/webviewScripts';
import { ServiceGlyph } from './ServiceGlyph';
import { AccountHoverPopover } from './AccountHoverPopover';
import { ColumnFindBar } from './ColumnFindBar';
import { ColumnHeaderMenu } from './ColumnHeaderMenu';
import { ColumnSettingsPanel } from './ColumnSettingsPanel';
import { RssFeedView } from './RssFeedView';
import {
  areSameNormalizedUrl,
  AUTO_REFRESH_OPTIONS,
  extractPageHintFromUrl,
  formatCountdown,
  isMediaViewerUrl,
  normalizeServiceUrl,
} from '../lib/columnUrlHelpers';
import { useColumnResize } from '../hooks/useColumnResize';
import { recordWebviewError } from '../lib/diagnosticsLog';
import { acquireWebviewLoadSlot } from '../lib/webviewLoadQueue';

const SERVICE_REFRESH_MIN_GAP_MS = 12_000;
const IDLE_SLOWDOWN_THRESHOLD_MS = 5 * 60 * 1000;
const IDLE_SLOWDOWN_MULTIPLIER = 2.5;
const lastAutoRefreshByService = new Map<ServiceKind, number>();
let lastUserActivityAt = Date.now();
let idleActivityListenersAttached = false;

function ensureIdleActivityListeners(): void {
  if (idleActivityListenersAttached || typeof window === 'undefined') {
    return;
  }
  idleActivityListenersAttached = true;
  const markActive = () => {
    lastUserActivityAt = Date.now();
  };
  window.addEventListener('pointerdown', markActive, { passive: true, capture: true });
  window.addEventListener('keydown', markActive, { passive: true, capture: true });
  window.addEventListener('wheel', markActive, { passive: true, capture: true });
  window.addEventListener('focus', markActive, { passive: true });
}

function getIdleMultiplier(): number {
  return Date.now() - lastUserActivityAt >= IDLE_SLOWDOWN_THRESHOLD_MS
    ? IDLE_SLOWDOWN_MULTIPLIER
    : 1;
}

function computeJitteredIntervalMs(
  baseSec: number,
  backoffFactor: number,
  isBackgroundHidden = false
): number {
  const idleOrBgMultiplier = isBackgroundHidden
    ? Math.max(2, getIdleMultiplier())
    : getIdleMultiplier();
  const scaledMs =
    baseSec * 1000 * Math.max(1, Math.min(4, backoffFactor)) * idleOrBgMultiplier;
  // Apply +/-18% natural jitter to avoid robotic fixed-interval access patterns
  const jitterMultiplier = 0.82 + Math.random() * 0.36;
  return Math.max(20_000, Math.round(scaledMs * jitterMultiplier));
}

interface TimelineColumnViewProps {
  column: TimelineColumn;
  account: AccountProfile;
  unreadCounts: UnreadCounts;
  mutedKeywords: string[];
  alertKeywords: string[];
  urlBookmarks: UrlBookmark[];
  resolvedTheme: ResolvedTheme;
  webviewFontPreset: WebViewFontPreset;
  unifyBackgroundTheme: boolean;
  index: number;
  totalCount: number;
  isHidden: boolean;
  sleepWhenHidden: boolean;
  xPassiveRefreshOnly?: boolean;
  backgroundAutoRefresh?: boolean;
  isActive: boolean;
  isHighlighted: boolean;
  isRemoving: boolean;
  isDragging: boolean;
  dropEdge: 'left' | 'right' | null;
  reloadSignal: number;
  safeReloadSignal: number;
  onlineRecoverSignal: number;
  isOffline: boolean;
  scrollTopSignal: number;
  findOpenSignal: number;
  historyNavSignal?: { seq: number; direction: 'back' | 'forward' };
  onFocusColumn: (columnId: string) => void;
  onUpdateColumn: (columnId: string, patch: Partial<TimelineColumn>) => void;
  onDuplicateColumn: (columnId: string) => void;
  onToggleUrlBookmark: (payload: {
    url: string;
    label?: string;
    service?: ServiceKind;
  }) => void;
  onRemoveUrlBookmark: (bookmarkId: string) => void;
  onOpenLoginWindow: (account: AccountProfile, url?: string) => void;
  onMoveColumn: (columnId: string, direction: -1 | 1) => void;
  onRemoveColumn: (columnId: string) => void;
  onResizeStateChange: (isResizing: boolean) => void;
  onReportUnreadCounts: (columnId: string, accountId: string, counts: UnreadCounts) => void;
  onReportNotificationItems: (
    columnId: string,
    accountId: string,
    items: NotificationFeedItem[] | null,
    scrolledDown?: boolean
  ) => void;
  onMarkAccountRead: (accountId: string, kind: 'notifications' | 'dm') => void;
  onExtendNotifyWarmup?: () => void;
  onReportLoadTiming?: (columnId: string, loadMs: number) => void;
  onKeywordAlert?: (payload: {
    account: AccountProfile;
    column: TimelineColumn;
    keyword: string;
    snippet: string;
    postKey?: string;
  }) => void;
  onSaveReadLater?: (payload: { url: string; title: string; snippet?: string }) => void;
  onDragStartColumn: (columnId: string) => void;
  onDragOverColumn: (columnId: string, edge: 'left' | 'right') => void;
  onDropColumn: (targetColumnId: string, edge: 'left' | 'right') => void;
  onDragEndColumn: () => void;
}

export function TimelineColumnView({
  column,
  account,
  unreadCounts,
  mutedKeywords,
  alertKeywords,
  urlBookmarks,
  resolvedTheme,
  webviewFontPreset,
  unifyBackgroundTheme,
  index,
  totalCount,
  isHidden,
  sleepWhenHidden,
  xPassiveRefreshOnly = false,
  backgroundAutoRefresh = true,
  isActive,
  isHighlighted,
  isRemoving,
  isDragging,
  dropEdge,
  reloadSignal,
  safeReloadSignal,
  onlineRecoverSignal,
  isOffline,
  scrollTopSignal,
  findOpenSignal,
  historyNavSignal,
  onFocusColumn,
  onUpdateColumn,
  onDuplicateColumn,
  onToggleUrlBookmark,
  onRemoveUrlBookmark,
  onOpenLoginWindow,
  onMoveColumn,
  onRemoveColumn,
  onResizeStateChange,
  onReportUnreadCounts,
  onReportNotificationItems,
  onMarkAccountRead,
  onExtendNotifyWarmup,
  onReportLoadTiming,
  onKeywordAlert,
  onSaveReadLater,
  onDragStartColumn,
  onDragOverColumn,
  onDropColumn,
  onDragEndColumn,
}: TimelineColumnViewProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const webviewRef = useRef<ElectronWebViewElement | null>(null);
  const initialUrlRef = useRef<string>(column.url);
  const compactCssKeyRef = useRef<string | null>(null);
  const readOnlyCssKeyRef = useRef<string | null>(null);
  const surfaceCssKeyRef = useRef<string | null>(null);
  const appliedSurfaceSigRef = useRef<string | null>(null);
  const fontCssKeyRef = useRef<string | null>(null);
  const appliedFontPresetRef = useRef<WebViewFontPreset | null>(null);
  const isDomReadyRef = useRef(false);
  const lastCrashAutoReloadAtRef = useRef<number>(0);
  const compactModeRef = useRef(column.compactMode);
  const readOnlyRef = useRef(column.readOnly);
  const mutedRef = useRef(Boolean(column.muted));
  const cleanModeRef = useRef(Boolean(column.cleanMode));
  const mediaOnlyRef = useRef(Boolean(column.mediaOnly));
  const xPassiveRefreshOnlyRef = useRef(Boolean(xPassiveRefreshOnly));
  const backgroundAutoRefreshRef = useRef(backgroundAutoRefresh !== false);
  const mutedKeywordsRef = useRef(mutedKeywords);
  const alertKeywordsRef = useRef(alertKeywords);
  const onKeywordAlertRef = useRef(onKeywordAlert);
  const accountRef = useRef(account);
  const columnRef = useRef(column);
  const resolvedThemeRef = useRef(resolvedTheme);
  const webviewFontPresetRef = useRef(webviewFontPreset);
  const unifyBackgroundThemeRef = useRef(unifyBackgroundTheme);
  const zoomFactor = clampColumnZoom(column.zoomFactor);
  const zoomFactorRef = useRef(zoomFactor);
  const indexRef = useRef(index);
  indexRef.current = index;
  const zoomHudTimerRef = useRef<number | null>(null);
  const onUpdateColumnRef = useRef(onUpdateColumn);
  const styleSyncChainRef = useRef<Promise<void>>(Promise.resolve());

  compactModeRef.current = column.compactMode;
  readOnlyRef.current = column.readOnly;
  mutedRef.current = Boolean(column.muted);
  cleanModeRef.current = Boolean(column.cleanMode);
  mediaOnlyRef.current = Boolean(column.mediaOnly);
  xPassiveRefreshOnlyRef.current = Boolean(xPassiveRefreshOnly);
  backgroundAutoRefreshRef.current = backgroundAutoRefresh !== false;
  mutedKeywordsRef.current = mutedKeywords;
  alertKeywordsRef.current = alertKeywords;
  onKeywordAlertRef.current = onKeywordAlert;
  accountRef.current = account;
  columnRef.current = column;
  resolvedThemeRef.current = resolvedTheme;
  webviewFontPresetRef.current = webviewFontPreset;
  unifyBackgroundThemeRef.current = unifyBackgroundTheme;
  zoomFactorRef.current = zoomFactor;
  onUpdateColumnRef.current = onUpdateColumn;

  const [isLoading, setIsLoading] = useState(false);
  const [localRssReloadSeq, setLocalRssReloadSeq] = useState(0);
  const [loadDoneFlash, setLoadDoneFlash] = useState(false);
  const loadFlashTimerRef = useRef<number | null>(null);
  const wasLoadingRef = useRef(false);
  const [staggerReady, setStaggerReady] = useState(false);
  const staggerGrantedRef = useRef(false);
  const releaseLoadSlotRef = useRef<(() => void) | null>(null);
  const releaseLoadSlot = () => {
    if (releaseLoadSlotRef.current) {
      const release = releaseLoadSlotRef.current;
      releaseLoadSlotRef.current = null;
      release();
    }
  };
  useEffect(() => () => releaseLoadSlot(), []);
  const [isSurfaceReady, setIsSurfaceReady] = useState(false);
  const [zoomHudVisible, setZoomHudVisible] = useState(false);
  const [roFlash, setRoFlash] = useState(false);
  const [manualExpanded, setManualExpanded] = useState(false);
  const [urlMediaExpanded, setUrlMediaExpanded] = useState(false);
  const [lightboxExpanded, setLightboxExpanded] = useState(false);
  const [htmlFullscreenExpanded, setHtmlFullscreenExpanded] = useState(false);
  const [dismissedAutoExpand, setDismissedAutoExpand] = useState(false);
  const [isExpandReflowing, setIsExpandReflowing] = useState(false);
  const prevExpandedRef = useRef<boolean | null>(null);
  const savedStageScrollLeftRef = useRef<number | null>(null);
  const [dotPopover, setDotPopover] = useState<{ x: number; y: number } | null>(null);
  const [headerMenu, setHeaderMenu] = useState<{ x: number; y: number } | null>(null);
  const [keywordAlertPill, setKeywordAlertPill] = useState<string | null>(null);
  const keywordAlertPillTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (keywordAlertPillTimerRef.current !== null) {
        window.clearTimeout(keywordAlertPillTimerRef.current);
        keywordAlertPillTimerRef.current = null;
      }
    };
  }, []);
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatchCase, setFindMatchCase] = useState(false);
  const [recentFindQueries, setRecentFindQueries] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('multitimeline:column-find-history');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const [findResult, setFindResult] = useState<{ active: number; total: number }>({
    active: 0,
    total: 0,
  });
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const prevReadOnlyForFlashRef = useRef<boolean | null>(null);
  const dotPopoverTimerRef = useRef<number | null>(null);
  const [loadError, setLoadError] = useState<{ code: number; description: string } | null>(
    null
  );
  const loadErrorRef = useRef<{ code: number; description: string } | null>(null);
  loadErrorRef.current = loadError;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(column.url);
  const [pageHint, setPageHint] = useState<string | null>(() =>
    extractPageHintFromUrl(column.url)
  );
  const { isResizing, isSnapped, resizeHudY, handleResizePointerDown } =
    useColumnResize({
      columnId: column.id,
      currentWidth: column.width,
      onUpdateWidth: (id, width) => onUpdateColumn(id, { width }),
      onResizeStateChange,
    });
  const [autoRefreshRemainingSec, setAutoRefreshRemainingSec] = useState<number | null>(
    null
  );
  const nextAutoRefreshAtRef = useRef<number | null>(null);
  const autoRefreshBackoffRef = useRef<number>(1);
  const prevNotifRef = useRef<number | null>(null);
  const prevDmRef = useRef<number | null>(null);
  const notifPulseRef = useRef(0);
  const dmPulseRef = useRef(0);

  if (prevNotifRef.current !== null && unreadCounts.notifications > prevNotifRef.current) {
    notifPulseRef.current += 1;
  }
  prevNotifRef.current = unreadCounts.notifications;

  if (prevDmRef.current !== null && unreadCounts.dm > prevDmRef.current) {
    dmPulseRef.current += 1;
  }
  prevDmRef.current = unreadCounts.dm;

  const [viewportPriorityReady, setViewportPriorityReady] = useState(false);

  useEffect(() => {
    if (staggerReady || viewportPriorityReady || isHidden) {
      return;
    }
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setViewportPriorityReady(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(section);
    return () => {
      observer.disconnect();
    };
  }, [staggerReady, viewportPriorityReady, isHidden]);

  const isElectronRuntime = Boolean(window.desktop);
  const isRssColumn = Boolean(column.rssFeedUrl);
  const shouldSuspendWebview =
    isRssColumn || (isHidden && sleepWhenHidden) || !staggerReady;
  const isHiddenRef = useRef(isHidden);
  const isOfflineRef = useRef(isOffline);
  const shouldSuspendRef = useRef(shouldSuspendWebview);
  isHiddenRef.current = isHidden;
  isOfflineRef.current = isOffline;
  shouldSuspendRef.current = shouldSuspendWebview;
  const prevSuspendedRef = useRef(shouldSuspendWebview);
  if (prevSuspendedRef.current && !shouldSuspendWebview) {
    initialUrlRef.current = urlDraft || column.url;
    isDomReadyRef.current = false;
  }
  prevSuspendedRef.current = shouldSuspendWebview;
  const accent = ACCENT_COLORS[account.color];
  const service = getAccountService(account);
  const accountHandleHint =
    account.handle?.trim() ||
    (account.name.trim().startsWith('@') ? account.name.trim() : '');
  const servicePresets = getServiceViewPresets(
    service,
    account.instanceUrl,
    accountHandleHint
  );

  const enqueueStyleSync = (
    webview: ElectronWebViewElement,
    compactMode: boolean,
    readOnly: boolean
  ): Promise<void> => {
    const run = async () => {
      if (!isDomReadyRef.current) {
        return;
      }

      try {
        if (compactMode && !compactCssKeyRef.current) {
          compactCssKeyRef.current = await webview.insertCSS(getCompactModeCss(service));
        } else if (!compactMode && compactCssKeyRef.current) {
          await webview.removeInsertedCSS(compactCssKeyRef.current);
          compactCssKeyRef.current = null;
        }
      } catch {
        compactCssKeyRef.current = null;
      }

      try {
        if (readOnly && !readOnlyCssKeyRef.current) {
          readOnlyCssKeyRef.current = await webview.insertCSS(getReadOnlyLockCss(service));
        } else if (!readOnly && readOnlyCssKeyRef.current) {
          await webview.removeInsertedCSS(readOnlyCssKeyRef.current);
          readOnlyCssKeyRef.current = null;
        }
      } catch {
        readOnlyCssKeyRef.current = null;
      }

      try {
        const wantSurface = unifyBackgroundThemeRef.current;
        let surfaceMode: 'match' | 'force' | null = null;
        if (wantSurface) {
          if (
            surfaceCssKeyRef.current &&
            appliedSurfaceSigRef.current?.endsWith(':force')
          ) {
            await webview.removeInsertedCSS(surfaceCssKeyRef.current);
            surfaceCssKeyRef.current = null;
            appliedSurfaceSigRef.current = null;
          }
          const detected = await webview.executeJavaScript(
            buildDetectPagePolarityScript(service)
          );
          const appIsDark =
            resolvedThemeRef.current === 'dark' || resolvedThemeRef.current === 'slate';
          const polarityMatches =
            detected === 'dark' ? appIsDark : detected === 'light' ? !appIsDark : false;
          if (polarityMatches) {
            surfaceMode = 'match';
          } else if (service === 'x' && (detected === 'dark' || detected === 'light')) {
            surfaceMode = 'force';
          }
        }
        const nextSig = surfaceMode
          ? `${service}:${resolvedThemeRef.current}:${surfaceMode}`
          : null;
        if (appliedSurfaceSigRef.current !== nextSig) {
          if (surfaceCssKeyRef.current) {
            await webview.removeInsertedCSS(surfaceCssKeyRef.current);
            surfaceCssKeyRef.current = null;
          }
          if (surfaceMode === 'match') {
            surfaceCssKeyRef.current = await webview.insertCSS(
              getUnifiedSurfaceCss(service, resolvedThemeRef.current)
            );
          } else if (surfaceMode === 'force') {
            surfaceCssKeyRef.current = await webview.insertCSS(
              getForcedSurfaceCss(service, resolvedThemeRef.current)
            );
          }
          appliedSurfaceSigRef.current = nextSig;
        }
      } catch {
        surfaceCssKeyRef.current = null;
        appliedSurfaceSigRef.current = null;
      }

      try {
        const nextFontPreset = webviewFontPresetRef.current;
        if (appliedFontPresetRef.current !== nextFontPreset) {
          if (fontCssKeyRef.current) {
            await webview.removeInsertedCSS(fontCssKeyRef.current);
            fontCssKeyRef.current = null;
          }
          const fontCss = getWebViewFontCss(nextFontPreset);
          if (fontCss) {
            fontCssKeyRef.current = await webview.insertCSS(fontCss);
          }
          appliedFontPresetRef.current = nextFontPreset;
        }
      } catch {
        fontCssKeyRef.current = null;
        appliedFontPresetRef.current = null;
      }

      try {
        await webview.executeJavaScript(buildReadOnlyKeyGuardScript(readOnly, service));
      } catch {
        // Ignore transient script errors during navigation
      }

      try {
        await webview.executeJavaScript(
          buildCleanFilterScript(
            cleanModeRef.current,
            mutedKeywordsRef.current,
            service,
            alertKeywordsRef.current,
            accent.hex,
            mediaOnlyRef.current
          )
        );
      } catch {
        // Ignore transient script errors during navigation
      }

      try {
        await webview.executeJavaScript(buildMediaLightboxWatchScript(service));
      } catch {
        // Ignore transient script errors during navigation
      }

      if (service === 'x') {
        try {
          await webview.executeJavaScript(X_VIEW_COUNT_ENHANCER_SCRIPT);
          const currentUrl = webview.getURL() || '';
          if (/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/i\/lists\/?(?:[?#].*)?$/i.test(currentUrl)) {
            const resolvedListsUrl = (await webview.executeJavaScript(`(() => {
              const listLink = document.querySelector('a[href$="/lists"]:not([href*="/i/lists"])');
              if (listLink instanceof HTMLAnchorElement && listLink.href && !/\\/i\\/lists/i.test(listLink.href)) {
                return listLink.href;
              }
              const profileLink = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
              if (profileLink instanceof HTMLAnchorElement) {
                const seg = new URL(profileLink.href).pathname.replace(/^\\/+|\\/+$/g, '');
                if (seg && /^[a-zA-Z0-9_]+$/.test(seg) && seg.toLowerCase() !== 'i') {
                  return 'https://x.com/' + seg + '/lists';
                }
              }
              return '';
            })();`)) as string;
            if (resolvedListsUrl) {
              void webview.loadURL(resolvedListsUrl).catch(() => {});
            }
          }
        } catch {
          // Ignore transient script errors during navigation
        }
      }
    };

    const next = styleSyncChainRef.current.then(run, run);
    styleSyncChainRef.current = next;
    return next;
  };

  useEffect(() => {
    setUrlDraft(column.url);
  }, [column.url]);

  const reportUnreadRef = useRef(onReportUnreadCounts);
  reportUnreadRef.current = onReportUnreadCounts;
  const reportNotificationItemsRef = useRef(onReportNotificationItems);
  reportNotificationItemsRef.current = onReportNotificationItems;
  const markReadRef = useRef(onMarkAccountRead);
  markReadRef.current = onMarkAccountRead;
  const extendWarmupRef = useRef(onExtendNotifyWarmup);
  extendWarmupRef.current = onExtendNotifyWarmup;
  const reportLoadTimingRef = useRef(onReportLoadTiming);
  reportLoadTimingRef.current = onReportLoadTiming;
  const loadStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (isRssColumn || (isHidden && sleepWhenHidden)) {
      releaseLoadSlot();
      return;
    }
    if (staggerGrantedRef.current) {
      return;
    }
    let cancelled = false;
    const priority = viewportPriorityReady ? indexRef.current : 1000 + indexRef.current;
    const release = acquireWebviewLoadSlot(column.id, priority, () => {
      if (!cancelled) {
        staggerGrantedRef.current = true;
        setStaggerReady(true);
      }
    });
    releaseLoadSlotRef.current = release;
    return () => {
      cancelled = true;
      if (!staggerGrantedRef.current) {
        releaseLoadSlot();
      }
    };
  }, [column.id, isRssColumn, isHidden, sleepWhenHidden, viewportPriorityReady]);

  useEffect(() => {
    if (!settingsOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsOpen(false);
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      const section = sectionRef.current;
      if (section && !section.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (shouldSuspendWebview) {
      isDomReadyRef.current = false;
      setIsSurfaceReady(false);
    }
  }, [shouldSuspendWebview]);

  useEffect(() => {
    if (isSurfaceReady || !isElectronRuntime || shouldSuspendWebview) {
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSurfaceReady(true);
    }, 3000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isSurfaceReady, isElectronRuntime, shouldSuspendWebview]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime) {
      return;
    }

    const pollUnreadCounts = async () => {
      if (!isDomReadyRef.current) {
        return;
      }
      try {
        const result = (await webview.executeJavaScript(
          getReadUnreadCountsScript(service)
        )) as Partial<UnreadCounts> | null;
        if (result && typeof result === 'object') {
          const notifications =
            typeof result.notifications === 'number' && Number.isFinite(result.notifications)
              ? Math.max(0, result.notifications)
              : 0;
          const dm =
            typeof result.dm === 'number' && Number.isFinite(result.dm)
              ? Math.max(0, result.dm)
              : 0;
          reportUnreadRef.current(column.id, account.id, { notifications, dm });
        }
      } catch {
        // Ignore transient script errors during navigation
      }

      try {
        const rawNotifResult = (await webview.executeJavaScript(
          READ_NOTIFICATION_ITEMS_SCRIPT
        )) as { items?: NotificationFeedItem[]; scrolledDown?: boolean } | null;
        if (rawNotifResult === null) {
          reportNotificationItemsRef.current(column.id, account.id, null, false);
        } else if (rawNotifResult && Array.isArray(rawNotifResult.items)) {
          reportNotificationItemsRef.current(
            column.id,
            account.id,
            rawNotifResult.items,
            Boolean(rawNotifResult.scrolledDown)
          );
        }
      } catch {
        // Ignore transient script errors during navigation
      }
    };

    let revealTimer: number | null = null;
    const scheduleReveal = (delayMs = 90) => {
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
      }
      revealTimer = window.setTimeout(() => {
        revealTimer = null;
        setIsSurfaceReady(true);
      }, delayMs);
    };

    const handleStartLoading = () => {
      wasLoadingRef.current = true;
      loadStartedAtRef.current = performance.now();
      setIsLoading(true);
      setLoadError(null);
      extendWarmupRef.current?.();
    };
    const handleStopLoading = () => {
      releaseLoadSlot();
      setIsLoading(false);
      if (loadStartedAtRef.current !== null) {
        const elapsed = Math.max(1, Math.round(performance.now() - loadStartedAtRef.current));
        loadStartedAtRef.current = null;
        reportLoadTimingRef.current?.(column.id, elapsed);
      }
      if (wasLoadingRef.current) {
        wasLoadingRef.current = false;
        setLoadDoneFlash(true);
        if (loadFlashTimerRef.current !== null) {
          window.clearTimeout(loadFlashTimerRef.current);
        }
        loadFlashTimerRef.current = window.setTimeout(() => {
          loadFlashTimerRef.current = null;
          setLoadDoneFlash(false);
        }, 420);
      }
      if (isDomReadyRef.current) {
        try {
          webview.setZoomFactor(zoomFactorRef.current);
        } catch {
          // Ignore if webview not ready
        }
        void enqueueStyleSync(webview, compactModeRef.current, readOnlyRef.current);
        scheduleReveal(60);
      }
      void pollUnreadCounts();
    };

    const handleDidFailLoad = (event: Event) => {
      const failEvent = event as Event & {
        errorCode?: number;
        errorDescription?: string;
        isMainFrame?: boolean;
      };
      if (failEvent.isMainFrame === false || failEvent.errorCode === -3) {
        return;
      }
      releaseLoadSlot();
      setIsLoading(false);
      setIsSurfaceReady(true);
      const description =
        failEvent.errorDescription || 'ページの読み込みに失敗しました';
      recordWebviewError({
        kind: 'load-fail',
        service,
        columnTitle: columnRef.current.title || account.name,
        code: failEvent.errorCode ?? -1,
        reason: description,
      });
      setLoadError({
        code: failEvent.errorCode ?? -1,
        description,
      });
      autoRefreshBackoffRef.current = Math.min(4, autoRefreshBackoffRef.current * 2);
    };

    const notifyReadIfOnInboxUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl);
        if (
          parsed.pathname.startsWith('/notifications') ||
          parsed.pathname.startsWith('/activity') ||
          parsed.pathname.startsWith('/my/notifications') ||
          parsed.pathname.startsWith('/accounts/activity')
        ) {
          markReadRef.current(account.id, 'notifications');
        } else if (
          parsed.pathname.startsWith('/messages') ||
          parsed.pathname.startsWith('/conversations') ||
          parsed.pathname.startsWith('/direct/inbox') ||
          parsed.pathname.startsWith('/inbox')
        ) {
          markReadRef.current(account.id, 'dm');
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    const handleDomReady = () => {
      releaseLoadSlot();
      isDomReadyRef.current = true;
      compactCssKeyRef.current = null;
      readOnlyCssKeyRef.current = null;
      surfaceCssKeyRef.current = null;
      appliedSurfaceSigRef.current = null;
      fontCssKeyRef.current = null;
      appliedFontPresetRef.current = null;
      try {
        const currentUrl = webview.getURL();
        notifyReadIfOnInboxUrl(currentUrl);
        setPageHint(extractPageHintFromUrl(currentUrl));
        setUrlMediaExpanded(isMediaViewerUrl(service, currentUrl));
      } catch {
        // Ignore
      }
      try {
        webview.setAudioMuted(mutedRef.current);
      } catch {
        // Ignore
      }
      try {
        webview.setZoomFactor(zoomFactorRef.current);
      } catch {
        // Ignore
      }
      void enqueueStyleSync(webview, compactModeRef.current, readOnlyRef.current).finally(
        () => {
          scheduleReveal(80);
        }
      );
      void pollUnreadCounts();
    };

    const handlePageTitleUpdated = () => {
      void pollUnreadCounts();
    };

    const handleDidNavigate = () => {
      setFindResult({ active: 0, total: 0 });
      try {
        const currentUrl = webview.getURL();
        if (currentUrl) {
          setUrlDraft(currentUrl);
          setPageHint(extractPageHintFromUrl(currentUrl));
          notifyReadIfOnInboxUrl(currentUrl);
          setUrlMediaExpanded(isMediaViewerUrl(service, currentUrl));
        }
        webview.setZoomFactor(zoomFactorRef.current);
      } catch {
        // Ignore if webview not ready
      }
      void pollUnreadCounts();
    };

    const handleFoundInPage = (event: Event) => {
      const foundEvent = event as Event & {
        result?: { activeMatchOrdinal?: number; matches?: number };
      };
      const result = foundEvent.result;
      if (!result) {
        return;
      }
      setFindResult({
        active: result.activeMatchOrdinal ?? 0,
        total: result.matches ?? 0,
      });
    };

    const handleConsoleMessage = (event: Event) => {
      const msg = (event as Event & { message?: string }).message;
      if (msg === '__MT_MEDIA_LIGHTBOX__:1') {
        setLightboxExpanded(true);
      } else if (msg === '__MT_MEDIA_LIGHTBOX__:0') {
        setLightboxExpanded(false);
      } else if (typeof msg === 'string' && msg.startsWith('__MT_KEYWORD_ALERT__:')) {
        if (isTempMutedRef.current) {
          return;
        }
        try {
          const parsed = JSON.parse(
            msg.slice('__MT_KEYWORD_ALERT__:'.length)
          ) as { keyword?: string; snippet?: string; postKey?: string };
          if (parsed.keyword) {
            setKeywordAlertPill(parsed.keyword);
            if (keywordAlertPillTimerRef.current !== null) {
              window.clearTimeout(keywordAlertPillTimerRef.current);
            }
            keywordAlertPillTimerRef.current = window.setTimeout(() => {
              keywordAlertPillTimerRef.current = null;
              setKeywordAlertPill(null);
            }, 6000);
            onKeywordAlertRef.current?.({
              account: accountRef.current,
              column: columnRef.current,
              keyword: parsed.keyword,
              snippet: parsed.snippet ?? '',
              postKey: parsed.postKey,
            });
          }
        } catch {
          // Ignore malformed alert payload
        }
      }
    };

    const handleEnterHtmlFullscreen = () => {
      setHtmlFullscreenExpanded(true);
    };

    const handleLeaveHtmlFullscreen = () => {
      setHtmlFullscreenExpanded(false);
    };

    let crashReloadTimer: number | null = null;
    const handleRenderProcessGone = (event: Event) => {
      const goneEvent = event as Event & {
        details?: { reason?: string; exitCode?: number };
      };
      const reason = goneEvent.details?.reason ?? 'crashed';
      if (reason === 'clean-exit') {
        return;
      }
      releaseLoadSlot();
      isDomReadyRef.current = false;
      setIsLoading(false);
      setIsSurfaceReady(true);
      recordWebviewError({
        kind: 'crash',
        service,
        columnTitle: columnRef.current.title || account.name,
        code: goneEvent.details?.exitCode,
        reason: `render-process-gone (${reason})`,
      });

      const now = Date.now();
      if (now - lastCrashAutoReloadAtRef.current > 60_000) {
        lastCrashAutoReloadAtRef.current = now;
        setLoadError(null);
        setIsLoading(true);
        crashReloadTimer = window.setTimeout(() => {
          crashReloadTimer = null;
          if (webviewRef.current !== webview || shouldSuspendRef.current) {
            return;
          }
          try {
            webview.reload();
          } catch {
            setIsLoading(false);
            setLoadError({
              code: -999,
              description: `表示プロセスが終了しました (${reason})`,
            });
          }
        }, 400);
        return;
      }

      const reasonLabel =
        reason === 'oom'
          ? 'メモリ不足により表示プロセスが停止しました'
          : `表示プロセスが予期せず終了しました (${reason})`;
      setLoadError({ code: -999, description: reasonLabel });
    };

    webview.addEventListener('did-start-loading', handleStartLoading);
    webview.addEventListener('did-stop-loading', handleStopLoading);
    webview.addEventListener('did-fail-load', handleDidFailLoad);
    webview.addEventListener('dom-ready', handleDomReady);
    webview.addEventListener('page-title-updated', handlePageTitleUpdated);
    webview.addEventListener('did-navigate', handleDidNavigate);
    webview.addEventListener('did-navigate-in-page', handleDidNavigate);
    webview.addEventListener('found-in-page', handleFoundInPage);
    webview.addEventListener('console-message', handleConsoleMessage);
    webview.addEventListener('enter-html-full-screen', handleEnterHtmlFullscreen);
    webview.addEventListener('leave-html-full-screen', handleLeaveHtmlFullscreen);
    webview.addEventListener('render-process-gone', handleRenderProcessGone);

    const pollTimer = window.setInterval(() => {
      void pollUnreadCounts();
    }, 8000);

    return () => {
      window.clearInterval(pollTimer);
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
      }
      if (crashReloadTimer !== null) {
        window.clearTimeout(crashReloadTimer);
      }
      webview.removeEventListener('did-start-loading', handleStartLoading);
      webview.removeEventListener('did-stop-loading', handleStopLoading);
      webview.removeEventListener('did-fail-load', handleDidFailLoad);
      webview.removeEventListener('dom-ready', handleDomReady);
      webview.removeEventListener('page-title-updated', handlePageTitleUpdated);
      webview.removeEventListener('did-navigate', handleDidNavigate);
      webview.removeEventListener('did-navigate-in-page', handleDidNavigate);
      webview.removeEventListener('found-in-page', handleFoundInPage);
      webview.removeEventListener('console-message', handleConsoleMessage);
      webview.removeEventListener('enter-html-full-screen', handleEnterHtmlFullscreen);
      webview.removeEventListener('leave-html-full-screen', handleLeaveHtmlFullscreen);
      webview.removeEventListener('render-process-gone', handleRenderProcessGone);
    };
  }, [isElectronRuntime, shouldSuspendWebview, column.id, account.id]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime) {
      return;
    }
    void enqueueStyleSync(webview, column.compactMode, column.readOnly);
    const recheckTimer = window.setTimeout(() => {
      void enqueueStyleSync(webview, compactModeRef.current, readOnlyRef.current);
    }, 350);
    return () => {
      window.clearTimeout(recheckTimer);
    };
  }, [
    column.compactMode,
    column.readOnly,
    resolvedTheme,
    webviewFontPreset,
    unifyBackgroundTheme,
    isElectronRuntime,
  ]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime || !isDomReadyRef.current) {
      return;
    }
    try {
      webview.setAudioMuted(Boolean(column.muted));
    } catch {
      // Ignore if webview not ready
    }
  }, [column.muted, isElectronRuntime]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime || !isDomReadyRef.current) {
      return;
    }
    try {
      webview.setZoomFactor(zoomFactor);
    } catch {
      // Ignore if webview not ready
    }
  }, [zoomFactor, isElectronRuntime]);

  const showZoomHud = () => {
    setZoomHudVisible(true);
    if (zoomHudTimerRef.current !== null) {
      window.clearTimeout(zoomHudTimerRef.current);
    }
    zoomHudTimerRef.current = window.setTimeout(() => {
      zoomHudTimerRef.current = null;
      setZoomHudVisible(false);
    }, 900);
  };

  useEffect(() => {
    if (prevReadOnlyForFlashRef.current === null) {
      prevReadOnlyForFlashRef.current = column.readOnly;
      return;
    }
    if (prevReadOnlyForFlashRef.current === column.readOnly) {
      return;
    }
    prevReadOnlyForFlashRef.current = column.readOnly;
    setRoFlash(true);
    const timer = window.setTimeout(() => {
      setRoFlash(false);
    }, 240);
    return () => {
      window.clearTimeout(timer);
    };
  }, [column.readOnly]);

  useEffect(() => {
    return () => {
      if (zoomHudTimerRef.current !== null) {
        window.clearTimeout(zoomHudTimerRef.current);
      }
      if (dotPopoverTimerRef.current !== null) {
        window.clearTimeout(dotPopoverTimerRef.current);
      }
      if (loadFlashTimerRef.current !== null) {
        window.clearTimeout(loadFlashTimerRef.current);
      }
    };
  }, []);

  const applyZoomFactor = (nextRaw: number) => {
    const next = clampColumnZoom(nextRaw);
    if (next !== zoomFactorRef.current) {
      onUpdateColumnRef.current(column.id, { zoomFactor: next });
    }
    showZoomHud();
  };

  useEffect(() => {
    if (!isElectronRuntime || !window.desktop) {
      return;
    }
    return window.desktop.onWebViewZoomChanged((payload) => {
      const webview = webviewRef.current;
      if (!webview || !isDomReadyRef.current) {
        return;
      }
      try {
        if (webview.getWebContentsId() !== payload.webContentsId) {
          return;
        }
      } catch {
        return;
      }
      const delta =
        payload.direction === 'in' ? COLUMN_ZOOM_STEP : -COLUMN_ZOOM_STEP;
      applyZoomFactor(zoomFactorRef.current + delta);
    });
  }, [column.id, isElectronRuntime]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime || !isDomReadyRef.current) {
      return;
    }
    void webview
      .executeJavaScript(
        buildCleanFilterScript(
          Boolean(column.cleanMode),
          mutedKeywords,
          service,
          alertKeywords,
          accent.hex,
          Boolean(column.mediaOnly)
        )
      )
      .catch(() => {});
  }, [column.cleanMode, column.mediaOnly, mutedKeywords, alertKeywords, accent.hex, service, isElectronRuntime]);

  useEffect(() => {
    if (onlineRecoverSignal === 0 || !isElectronRuntime || !loadErrorRef.current) {
      return;
    }
    const delayMs = Math.min(4500, indexRef.current * 500);
    const timer = window.setTimeout(() => {
      const webview = webviewRef.current;
      if (!webview || !loadErrorRef.current) {
        return;
      }
      setLoadError(null);
      autoRefreshBackoffRef.current = 1;
      try {
        webview.reload();
      } catch {
        // Ignore transient reload error
      }
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [onlineRecoverSignal, isElectronRuntime]);

  const autoRefreshSecRef = useRef(column.autoRefreshSec);
  autoRefreshSecRef.current = column.autoRefreshSec;

  useEffect(() => {
    if (reloadSignal === 0) {
      return;
    }
    setLoadError(null);
    autoRefreshBackoffRef.current = 1;
    setIsSurfaceReady(false);
    const refreshSec = autoRefreshSecRef.current;
    if (refreshSec > 0) {
      const nextMs = computeJitteredIntervalMs(refreshSec, 1);
      nextAutoRefreshAtRef.current = Date.now() + nextMs;
      setAutoRefreshRemainingSec(Math.ceil(nextMs / 1000));
    }
    webviewRef.current?.reload();
  }, [reloadSignal]);

  const isTempMuted =
    typeof column.mutedUntil === 'number' && column.mutedUntil > Date.now();
  const isTempMutedRef = useRef(isTempMuted);
  isTempMutedRef.current = isTempMuted;

  useEffect(() => {
    if (typeof column.mutedUntil !== 'number') {
      return;
    }
    const remainingMs = column.mutedUntil - Date.now();
    if (remainingMs <= 0) {
      onUpdateColumnRef.current(column.id, { mutedUntil: null });
      return;
    }
    const delayMs = Math.min(remainingMs, 2_147_483_647);
    const timer = window.setTimeout(() => {
      onUpdateColumnRef.current(column.id, { mutedUntil: null });
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [column.id, column.mutedUntil]);

  const runSafeAutoRefresh = () => {
    if (
      !isElectronRuntime ||
      (document.hidden && !backgroundAutoRefreshRef.current) ||
      isHiddenRef.current ||
      shouldSuspendRef.current ||
      isOfflineRef.current ||
      loadErrorRef.current !== null ||
      isTempMutedRef.current
    ) {
      return;
    }
    const webview = webviewRef.current;
    if (!webview || !isDomReadyRef.current) {
      return;
    }
    lastAutoRefreshByService.set(service, Date.now());
    void webview
      .executeJavaScript(CAN_SAFE_AUTO_REFRESH_SCRIPT)
      .then((canRefresh) => {
        if (canRefresh !== true) {
          return;
        }
        autoRefreshBackoffRef.current = 1;
        if (service === 'x') {
          return webview.executeJavaScript(
            xPassiveRefreshOnlyRef.current
              ? TRY_X_BANNER_ONLY_REFRESH_SCRIPT
              : TRY_X_SOFT_REFRESH_SCRIPT
          );
        }
        if (service === 'bluesky') {
          return webview.executeJavaScript(TRY_BLUESKY_SOFT_REFRESH_SCRIPT);
        }
        if (service === 'mastodon' || service === 'misskey') {
          return webview
            .executeJavaScript(TRY_FEDIVERSE_SOFT_REFRESH_SCRIPT)
            .then((result) => {
              if (result === 'noop') {
                webview.reload();
              }
              return result;
            });
        }
        webview.reload();
        return undefined;
      })
      .catch(() => {
        autoRefreshBackoffRef.current = Math.min(4, autoRefreshBackoffRef.current * 2);
      });
  };

  useEffect(() => {
    if (safeReloadSignal === 0) {
      return;
    }
    runSafeAutoRefresh();
  }, [safeReloadSignal, isElectronRuntime, service]);

  useEffect(() => {
    if (scrollTopSignal === 0) {
      return;
    }
    void webviewRef.current?.executeJavaScript(SCROLL_TO_TOP_SCRIPT).catch(() => {});
  }, [scrollTopSignal]);

  useEffect(() => {
    ensureIdleActivityListeners();
    if (Boolean(column.rssFeedUrl) || column.autoRefreshSec <= 0) {
      nextAutoRefreshAtRef.current = null;
      autoRefreshBackoffRef.current = 1;
      setAutoRefreshRemainingSec(null);
      return;
    }

    const baseIntervalMs = column.autoRefreshSec * 1000;
    const initialJitterMs = computeJitteredIntervalMs(
      column.autoRefreshSec,
      autoRefreshBackoffRef.current
    );
    const initialStaggerMs = Math.min(
      baseIntervalMs,
      (indexRef.current % 6) * SERVICE_REFRESH_MIN_GAP_MS + Math.round(Math.random() * 4_000)
    );
    const firstDelayMs = Math.max(20_000, initialJitterMs + initialStaggerMs);
    nextAutoRefreshAtRef.current = Date.now() + firstDelayMs;
    setAutoRefreshRemainingSec(Math.ceil(firstDelayMs / 1000));
    let wasDocHidden = document.hidden;

    const handleVisibilityChange = () => {
      if (wasDocHidden && !document.hidden) {
        const targetAt = nextAutoRefreshAtRef.current;
        const maxForegroundRemainingMs = Math.max(20_000, column.autoRefreshSec * 1000);
        if (targetAt !== null && targetAt <= Date.now()) {
          const staggerMs = Math.min(30_000, Math.max(2_000, (indexRef.current + 1) * 4_000));
          nextAutoRefreshAtRef.current = Date.now() + staggerMs;
          setAutoRefreshRemainingSec(Math.ceil(staggerMs / 1000));
        } else if (
          targetAt !== null &&
          targetAt - Date.now() > maxForegroundRemainingMs
        ) {
          nextAutoRefreshAtRef.current = Date.now() + maxForegroundRemainingMs;
          setAutoRefreshRemainingSec(Math.ceil(maxForegroundRemainingMs / 1000));
        }
      }
      wasDocHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const timer = window.setInterval(() => {
      const targetAt = nextAutoRefreshAtRef.current;
      if (targetAt === null) {
        return;
      }
      if (document.hidden && !backgroundAutoRefreshRef.current) {
        wasDocHidden = true;
        return;
      }
      const now = Date.now();
      const remaining = Math.ceil((targetAt - now) / 1000);
      if (remaining > 0) {
        setAutoRefreshRemainingSec(remaining);
        return;
      }

      // Spread refreshes across columns sharing the same service
      const lastServiceAt = lastAutoRefreshByService.get(service) ?? 0;
      const elapsedSinceService = now - lastServiceAt;
      if (elapsedSinceService < SERVICE_REFRESH_MIN_GAP_MS) {
        const deferMs =
          SERVICE_REFRESH_MIN_GAP_MS -
          elapsedSinceService +
          Math.round(Math.random() * 4_000);
        nextAutoRefreshAtRef.current = now + deferMs;
        setAutoRefreshRemainingSec(Math.ceil(deferMs / 1000));
        return;
      }

      const nextIntervalMs = computeJitteredIntervalMs(
        column.autoRefreshSec,
        autoRefreshBackoffRef.current,
        document.hidden
      );
      nextAutoRefreshAtRef.current = now + nextIntervalMs;
      setAutoRefreshRemainingSec(Math.ceil(nextIntervalMs / 1000));

      runSafeAutoRefresh();
    }, 1000);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [column.autoRefreshSec, column.rssFeedUrl, isElectronRuntime, service]);

  const navigateTo = (targetUrl: string, viewKind?: ColumnViewKind) => {
    const normalized = normalizeServiceUrl(targetUrl, service, account.instanceUrl);
    const patch: Partial<TimelineColumn> = {
      url: normalized,
      ...(viewKind ? { viewKind, title: servicePresets[viewKind].label } : {}),
    };
    if (column.rssFeedUrl) {
      if (viewKind && viewKind !== 'custom') {
        patch.rssFeedUrl = undefined;
      } else {
        patch.rssFeedUrl = normalized;
      }
    }
    onUpdateColumn(column.id, patch);
    setUrlDraft(normalized);
    setFindResult({ active: 0, total: 0 });
    if (webviewRef.current && isElectronRuntime && !patch.rssFeedUrl) {
      setLoadError(null);
      setIsSurfaceReady(false);
      void webviewRef.current.loadURL(normalized).catch(() => {});
    }
  };

  const handleViewChange = (nextKind: ColumnViewKind) => {
    if (nextKind === 'notifications') {
      onMarkAccountRead(account.id, 'notifications');
    } else if (nextKind === 'messages') {
      onMarkAccountRead(account.id, 'dm');
    }
    if (nextKind === 'custom') {
      onUpdateColumn(column.id, { viewKind: 'custom', title: servicePresets.custom.label });
      setSettingsOpen(true);
      return;
    }
    navigateTo(servicePresets[nextKind].defaultUrl, nextKind);
  };

  const handleGoBack = () => {
    const webview = webviewRef.current;
    if (webview && webview.canGoBack()) {
      webview.goBack();
    }
  };

  const handleReturnToCustomUrl = () => {
    if (!column.url) {
      return;
    }
    navigateTo(column.url);
  };

  const handleReload = () => {
    if (column.rssFeedUrl) {
      setLocalRssReloadSeq((n) => n + 1);
      return;
    }
    setLoadError(null);
    autoRefreshBackoffRef.current = 1;
    setIsSurfaceReady(false);
    setFindResult({ active: 0, total: 0 });
    if (column.autoRefreshSec > 0) {
      const nextMs = computeJitteredIntervalMs(column.autoRefreshSec, 1);
      nextAutoRefreshAtRef.current = Date.now() + nextMs;
      setAutoRefreshRemainingSec(Math.ceil(nextMs / 1000));
    }
    webviewRef.current?.reload();
  };

  const handleScrollTop = () => {
    void webviewRef.current?.executeJavaScript(SCROLL_TO_TOP_SCRIPT).catch(() => {});
  };

  const handleOpenExternal = () => {
    const currentUrl = isElectronRuntime
      ? webviewRef.current?.getURL() || column.url
      : column.url;
    if (window.desktop) {
      void window.desktop.openExternal(currentUrl);
    } else {
      window.open(currentUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const isColumnDragEvent = (event: React.DragEvent<HTMLElement>): boolean =>
    Array.from(event.dataTransfer.types).includes('application/x-multitimeline-column');

  const handleSectionDragOver = (event: React.DragEvent<HTMLElement>) => {
    if (!isColumnDragEvent(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const edge: 'left' | 'right' =
      event.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
    onDragOverColumn(column.id, edge);
  };

  const handleSectionDrop = (event: React.DragEvent<HTMLElement>) => {
    if (!isColumnDragEvent(event)) {
      return;
    }
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const edge: 'left' | 'right' =
      event.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
    onDropColumn(column.id, edge);
  };

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) {
      return;
    }
    const handleNativeWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.deltaY === 0) {
        return;
      }
      event.preventDefault();
      const delta = event.deltaY < 0 ? COLUMN_ZOOM_STEP : -COLUMN_ZOOM_STEP;
      applyZoomFactor(zoomFactorRef.current + delta);
    };
    section.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      section.removeEventListener('wheel', handleNativeWheel);
    };
  }, [column.id]);

  const recordFindHistory = (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }
    setRecentFindQueries((prev) => {
      const next = [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 5);
      try {
        window.localStorage.setItem(
          'multitimeline:column-find-history',
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const runFindInPage = (
    query: string,
    options?: { forward?: boolean; findNext?: boolean; matchCase?: boolean }
  ) => {
    const webview = webviewRef.current;
    if (!webview || !isElectronRuntime || !isDomReadyRef.current) {
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      try {
        webview.stopFindInPage('clearSelection');
      } catch {
        // Ignore
      }
      setFindResult({ active: 0, total: 0 });
      return;
    }
    try {
      webview.findInPage(trimmed, {
        forward: options?.forward ?? true,
        findNext: options?.findNext ?? false,
        matchCase: options?.matchCase ?? findMatchCase,
      });
    } catch {
      // Ignore
    }
  };

  const closeFindBar = () => {
    setFindBarOpen(false);
    setFindResult({ active: 0, total: 0 });
    const webview = webviewRef.current;
    if (webview && isElectronRuntime && isDomReadyRef.current) {
      try {
        webview.stopFindInPage('clearSelection');
      } catch {
        // Ignore
      }
    }
  };

  useEffect(() => {
    if (findOpenSignal === 0) {
      return;
    }
    setFindBarOpen(true);
    window.requestAnimationFrame(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    });
  }, [findOpenSignal]);

  useEffect(() => {
    if (!historyNavSignal || !isElectronRuntime || shouldSuspendWebview) {
      return;
    }
    const webview = webviewRef.current;
    if (!webview) {
      return;
    }
    try {
      if (historyNavSignal.direction === 'back' && webview.canGoBack()) {
        webview.goBack();
      } else if (historyNavSignal.direction === 'forward' && webview.canGoForward()) {
        webview.goForward();
      }
    } catch {
      // Ignore transient navigation errors
    }
  }, [historyNavSignal, isElectronRuntime, shouldSuspendWebview]);

  useEffect(() => {
    if (!headerMenu) {
      return;
    }
    const handleCloseMenu = () => setHeaderMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHeaderMenu(null);
      }
    };
    window.addEventListener('pointerdown', handleCloseMenu);
    window.addEventListener('blur', handleCloseMenu);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handleCloseMenu);
      window.removeEventListener('blur', handleCloseMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [headerMenu]);

  const handleHeaderContextMenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const x = Math.min(Math.max(8, event.clientX), Math.max(8, window.innerWidth - 208));
    const y = Math.min(Math.max(8, event.clientY), Math.max(8, window.innerHeight - 240));
    setHeaderMenu({ x, y });
  };

  const autoExpanded =
    urlMediaExpanded || lightboxExpanded || htmlFullscreenExpanded;
  const isExpanded = manualExpanded || (autoExpanded && !dismissedAutoExpand);
  const hasUnread = unreadCounts.notifications > 0 || unreadCounts.dm > 0;

  useEffect(() => {
    if (!autoExpanded && dismissedAutoExpand) {
      setDismissedAutoExpand(false);
    }
  }, [autoExpanded, dismissedAutoExpand]);

  useLayoutEffect(() => {
    const stage = sectionRef.current?.closest('.deck-stage') as HTMLElement | null;
    if (!stage) {
      return;
    }
    if (isExpanded) {
      if (savedStageScrollLeftRef.current === null) {
        savedStageScrollLeftRef.current = stage.scrollLeft;
      }
    } else if (savedStageScrollLeftRef.current !== null) {
      stage.scrollLeft = savedStageScrollLeftRef.current;
      savedStageScrollLeftRef.current = null;
    }
  }, [isExpanded]);

  useEffect(() => {
    if (prevExpandedRef.current === null) {
      prevExpandedRef.current = isExpanded;
      return;
    }
    if (prevExpandedRef.current === isExpanded) {
      return;
    }
    prevExpandedRef.current = isExpanded;
    setIsExpandReflowing(true);
    const timer = window.setTimeout(() => {
      setIsExpandReflowing(false);
    }, 130);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) {
      return;
    }
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      setManualExpanded(false);
      if (autoExpanded) {
        setDismissedAutoExpand(true);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isExpanded, autoExpanded]);

  const handleToggleExpand = () => {
    if (isExpanded) {
      setManualExpanded(false);
      if (autoExpanded) {
        setDismissedAutoExpand(true);
      }
    } else {
      setDismissedAutoExpand(false);
      setManualExpanded(true);
    }
  };

  return (
    <>
      {isExpanded && !isHidden && (
        <div
          className="timeline-column-placeholder"
          style={{ width: `${column.width}px` }}
          aria-hidden="true"
        />
      )}
      <section
      ref={sectionRef}
      className="timeline-column"
      style={
        {
          width: `${column.width}px`,
          '--column-accent': accent.hex,
        } as React.CSSProperties
      }
      hidden={isHidden}
      data-column-id={column.id}
      data-active={isActive}
      data-loading={isLoading}
      data-resizing={isResizing}
      data-readonly={column.readOnly}
      data-ro-flash={roFlash}
      data-load-flash={loadDoneFlash}
      data-alert-hit={Boolean(keywordAlertPill)}
      data-has-unread={hasUnread}
      data-expanded={isExpanded}
      data-settings-open={settingsOpen}
      data-highlighted={isHighlighted}
      data-removing={isRemoving}
      data-dragging={isDragging}
      data-drop-edge={dropEdge ?? undefined}
      onPointerDown={() => onFocusColumn(column.id)}
      onDragOver={handleSectionDragOver}
      onDrop={handleSectionDrop}
      aria-label={`${account.name} - ${column.customLabel || column.title}`}
    >
      <div
        className="column-accent-bar"
        style={{ backgroundColor: accent.hex }}
      />

      <header
        className="column-header"
        onContextMenu={handleHeaderContextMenu}
        onDoubleClick={(event) => {
          const target = event.target as HTMLElement | null;
          if (
            target?.closest(
              'button, select, input, a, .column-drag-handle, .column-color-dot'
            )
          ) {
            return;
          }
          if (!isElectronRuntime || !webviewRef.current) {
            return;
          }
          void webviewRef.current
            .executeJavaScript(
              `(() => {
                const y = typeof window.scrollY === 'number' ? window.scrollY : 0;
                if (y > 24) {
                  window.__mtHeaderDblClickReturnY = y;
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (typeof window.__mtHeaderDblClickReturnY === 'number' && window.__mtHeaderDblClickReturnY > 24) {
                  const backY = window.__mtHeaderDblClickReturnY;
                  window.__mtHeaderDblClickReturnY = 0;
                  window.scrollTo({ top: backY, behavior: 'smooth' });
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              })();`
            )
            .catch(() => {});
        }}
      >
        <div className="column-identity">
          <span
            className="column-drag-handle"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('application/x-multitimeline-column', column.id);
              event.dataTransfer.setData('text/plain', column.id);
              onDragStartColumn(column.id);
            }}
            onDragEnd={onDragEndColumn}
            title="ドラッグしてカラムを並び替え"
            aria-label="ドラッグしてカラムを並び替え"
          >
            <GripVertical size={13} strokeWidth={1.75} />
          </span>
          <span
            className="color-dot column-color-dot"
            style={{ backgroundColor: accent.hex, color: accent.hex }}
            onMouseEnter={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.min(
                Math.max(12, rect.left),
                Math.max(12, window.innerWidth - 236)
              );
              const y = rect.bottom + 8;
              if (dotPopoverTimerRef.current !== null) {
                window.clearTimeout(dotPopoverTimerRef.current);
              }
              dotPopoverTimerRef.current = window.setTimeout(() => {
                dotPopoverTimerRef.current = null;
                setDotPopover({ x, y });
              }, 260);
            }}
            onMouseLeave={() => {
              if (dotPopoverTimerRef.current !== null) {
                window.clearTimeout(dotPopoverTimerRef.current);
                dotPopoverTimerRef.current = null;
              }
              setDotPopover(null);
            }}
            aria-label={account.name}
          />
          <span
            className="column-service-glyph"
            title={SERVICE_META[service].label}
            aria-label={SERVICE_META[service].label}
          >
            <ServiceGlyph service={service} size={12} />
          </span>

          <select
            className="column-view-select"
            value={column.viewKind}
            onChange={(e) => handleViewChange(e.target.value as ColumnViewKind)}
            aria-label="表示ビュー"
          >
            {(Object.keys(servicePresets) as ColumnViewKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {servicePresets[kind].label}
              </option>
            ))}
          </select>

          {column.customLabel ? (
            <span
              className="column-custom-label"
              title={
                pageHint
                  ? `${column.customLabel} (${pageHint})`
                  : column.customLabel
              }
            >
              {column.customLabel}
            </span>
          ) : (
            pageHint && (
              <span className="column-page-hint" title={pageHint}>
                {pageHint}
              </span>
            )
          )}

          {column.readOnly && (
            <span className="readonly-tag" title="誤爆防止のため閲覧専用ロック中">
              RO
            </span>
          )}

          {isTempMuted && (
            <button
              type="button"
              className="column-alert-hit-pill"
              onClick={() => onUpdateColumn(column.id, { mutedUntil: null })}
              title="30 分間一時ミュート中（自動更新停止・クリックで解除）"
            >
              休止中
            </button>
          )}

          {keywordAlertPill && (
            <span
              className="column-alert-hit-pill"
              title={`キーワード「${keywordAlertPill}」を検知`}
            >
              ★ {keywordAlertPill}
            </span>
          )}
        </div>

        {hasUnread && (
          <div className="column-unread-group">
            {unreadCounts.notifications > 0 && (
              <button
                key={`notif-${notifPulseRef.current}`}
                type="button"
                className="unread-pill"
                data-kind="notifications"
                data-pulse={notifPulseRef.current > 0}
                onClick={() => handleViewChange('notifications')}
                title={`未読通知 ${unreadCounts.notifications} 件（クリックで通知を表示）`}
                aria-label={`未読通知 ${unreadCounts.notifications} 件`}
              >
                <Bell size={10} strokeWidth={2.2} />
                <span>
                  {unreadCounts.notifications > 99 ? '99+' : unreadCounts.notifications}
                </span>
              </button>
            )}

            {unreadCounts.dm > 0 && (
              <button
                key={`dm-${dmPulseRef.current}`}
                type="button"
                className="unread-pill"
                data-kind="dm"
                data-pulse={dmPulseRef.current > 0}
                onClick={() => handleViewChange('messages')}
                title={`未読DM ${unreadCounts.dm} 件（クリックでDMを表示）`}
                aria-label={`未読DM ${unreadCounts.dm} 件`}
              >
                <Mail size={10} strokeWidth={2.2} />
                <span>{unreadCounts.dm > 99 ? '99+' : unreadCounts.dm}</span>
              </button>
            )}
          </div>
        )}

        <div className="column-actions">
          <div className="column-secondary-actions">
            <button
              type="button"
              className="icon-btn"
              disabled={shouldSuspendWebview}
              onClick={handleGoBack}
              title="戻る"
              aria-label="戻る"
            >
              <ChevronLeft size={14} strokeWidth={1.75} />
            </button>

            {column.viewKind === 'custom' && (
              <button
                type="button"
                className="icon-btn"
                disabled={shouldSuspendWebview}
                data-active={!areSameNormalizedUrl(urlDraft, column.url)}
                onClick={handleReturnToCustomUrl}
                title={`元のカスタムURLに戻る (${column.url})`}
                aria-label="元のカスタムURLに戻る"
              >
                <CornerUpLeft size={13} strokeWidth={1.75} />
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              disabled={shouldSuspendWebview}
              onClick={handleScrollTop}
              title="先頭へスクロール"
              aria-label="先頭へスクロール"
            >
              <ArrowUpToLine size={13} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className={
                autoRefreshRemainingSec !== null
                  ? 'icon-btn icon-btn-autorefresh'
                  : 'icon-btn'
              }
              disabled={shouldSuspendWebview && !column.rssFeedUrl}
              onClick={handleReload}
              title={(() => {
                if (autoRefreshRemainingSec === null) {
                  return '再読み込み';
                }
                const flags: string[] = ['±18%ジッター'];
                if (getIdleMultiplier() > 1) {
                  flags.push('放置減速中');
                }
                if (autoRefreshBackoffRef.current > 1) {
                  flags.push(`エラーバックオフ ×${autoRefreshBackoffRef.current}`);
                }
                if (service === 'x' && xPassiveRefreshOnly) {
                  flags.push('バナー待機');
                }
                return `再読み込み（次回自動更新まで残り ${formatCountdown(autoRefreshRemainingSec)} · ${flags.join(' / ')}）`;
              })()}
              aria-label="再読み込み"
            >
              {autoRefreshRemainingSec !== null && column.autoRefreshSec > 0 && (
                <svg
                  className="autorefresh-ring"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle className="autorefresh-ring-track" cx="12" cy="12" r="10.5" />
                  <circle
                    className="autorefresh-ring-progress"
                    cx="12"
                    cy="12"
                    r="10.5"
                    strokeDasharray={65.97}
                    strokeDashoffset={
                      65.97 *
                      Math.min(
                        1,
                        Math.max(0, autoRefreshRemainingSec / column.autoRefreshSec)
                      )
                    }
                  />
                </svg>
              )}
              <RefreshCw size={13} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="icon-btn"
              data-active={Boolean(column.muted)}
              onClick={() => onUpdateColumn(column.id, { muted: !column.muted })}
              title={column.muted ? '音声ミュートを解除' : 'このカラムの音声をミュート'}
              aria-label={column.muted ? '音声ミュートを解除' : 'このカラムの音声をミュート'}
            >
              {column.muted ? (
                <VolumeX size={13} strokeWidth={1.75} />
              ) : (
                <Volume2 size={13} strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              className="icon-btn"
              data-locked={column.readOnly}
              onClick={() => onUpdateColumn(column.id, { readOnly: !column.readOnly })}
              title={column.readOnly ? '閲覧専用ロックを解除' : '閲覧専用ロックを有効化（誤爆防止）'}
              aria-label={column.readOnly ? '閲覧専用ロックを解除' : '閲覧専用ロックを有効化'}
            >
              {column.readOnly ? (
                <Lock size={13} strokeWidth={1.8} />
              ) : (
                <LockOpen size={13} strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              className="icon-btn"
              data-active={column.compactMode}
              onClick={() => onUpdateColumn(column.id, { compactMode: !column.compactMode })}
              title={column.compactMode ? '標準レイアウトに戻す' : 'コンパクト表示（サイドバー非表示）'}
              aria-label="コンパクト表示切替"
            >
              {column.compactMode ? (
                <Minimize2 size={13} strokeWidth={1.75} />
              ) : (
                <Maximize2 size={13} strokeWidth={1.75} />
              )}
            </button>
          </div>

          <button
            type="button"
            className="icon-btn"
            data-active={isExpanded}
            onClick={handleToggleExpand}
            title={
              isExpanded
                ? '元のカラム幅に戻す'
                : 'このカラムをウィンドウ全体へ拡大（画像・動画表示時は自動展開）'
            }
            aria-label={isExpanded ? '元のカラム幅に戻す' : 'ウィンドウ全体へ拡大'}
          >
            {isExpanded ? (
              <Shrink size={13} strokeWidth={1.85} />
            ) : (
              <Expand size={13} strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            className="icon-btn"
            data-active={settingsOpen}
            onClick={() => setSettingsOpen((prev) => !prev)}
            title="カラム設定"
            aria-label="カラム設定"
          >
            <SlidersHorizontal size={13} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="column-loading-bar" data-loading={isLoading} />

      {findBarOpen && (
        <ColumnFindBar
          inputRef={findInputRef}
          query={findQuery}
          matchCase={findMatchCase}
          recentQueries={recentFindQueries}
          activeMatch={findResult.active}
          totalMatches={findResult.total}
          onChangeQuery={(next) => {
            setFindQuery(next);
            runFindInPage(next, { forward: true, findNext: false });
          }}
          onToggleMatchCase={() => {
            const nextMatchCase = !findMatchCase;
            setFindMatchCase(nextMatchCase);
            if (findQuery.trim()) {
              runFindInPage(findQuery, {
                forward: true,
                findNext: false,
                matchCase: nextMatchCase,
              });
            }
          }}
          onFindStep={(forward) => {
            recordFindHistory(findQuery);
            runFindInPage(findQuery, { forward, findNext: true });
          }}
          onSelectHistory={(historyQuery) => {
            setFindQuery(historyQuery);
            recordFindHistory(historyQuery);
            runFindInPage(historyQuery, { forward: true, findNext: false });
          }}
          onClose={closeFindBar}
        />
      )}

      <ColumnSettingsPanel
        open={settingsOpen}
        column={column}
        urlDraft={urlDraft}
        urlPlaceholder={`${normalizeInstanceOrigin(service, account.instanceUrl)}/...`}
        zoomFactor={zoomFactor}
        autoRefreshRemainingText={
          autoRefreshRemainingSec !== null
            ? formatCountdown(autoRefreshRemainingSec)
            : null
        }
        autoRefreshOptions={AUTO_REFRESH_OPTIONS}
        index={index}
        totalCount={totalCount}
        currentService={service}
        urlBookmarks={urlBookmarks}
        isCurrentUrlBookmarked={urlBookmarks.some((b) =>
          areSameNormalizedUrl(
            b.url,
            normalizeServiceUrl(urlDraft || column.url, service, account.instanceUrl)
          )
        )}
        onChangeUrlDraft={setUrlDraft}
        onSubmitUrl={() => navigateTo(urlDraft, 'custom')}
        onToggleBookmark={() => {
          const normalizedUrl = normalizeServiceUrl(
            urlDraft || column.url,
            service,
            account.instanceUrl
          );
          onToggleUrlBookmark({
            url: normalizedUrl,
            label: column.customLabel || extractPageHintFromUrl(normalizedUrl) || undefined,
            service,
          });
        }}
        onSelectBookmark={(bookmark) => {
          navigateTo(bookmark.url, 'custom');
          if (!column.customLabel && bookmark.label) {
            onUpdateColumn(column.id, { customLabel: bookmark.label });
          }
        }}
        onRemoveBookmark={onRemoveUrlBookmark}
        onChangeCustomLabel={(nextLabel) => {
          const normalized = nextLabel.slice(0, 40);
          onUpdateColumn(column.id, {
            customLabel: normalized.trim() ? normalized : undefined,
          });
        }}
        onChangeAutoRefresh={(autoRefreshSec) =>
          onUpdateColumn(column.id, { autoRefreshSec })
        }
        onToggleCleanMode={(cleanMode) => onUpdateColumn(column.id, { cleanMode })}
        onToggleMediaOnly={(mediaOnly) => onUpdateColumn(column.id, { mediaOnly })}
        onChangeZoom={applyZoomFactor}
        onMove={(dir) => onMoveColumn(column.id, dir)}
        onOpenExternal={handleOpenExternal}
        onRemove={() => onRemoveColumn(column.id)}
      />

      <div className="webview-frame">
        {column.rssFeedUrl ? (
          <RssFeedView
            feedUrl={column.rssFeedUrl}
            reloadSignal={reloadSignal + localRssReloadSeq}
            autoRefreshSec={column.autoRefreshSec}
            onSaveReadLater={onSaveReadLater}
          />
        ) : isElectronRuntime ? (
          shouldSuspendWebview ? null : (
          <>
            <webview
              ref={webviewRef}
              className="webview-element"
              data-ready={isSurfaceReady}
              data-reflowing={isExpandReflowing}
              src={initialUrlRef.current}
              partition={account.partition}
              {...({ allowpopups: 'true' } as Record<string, unknown>)}
              webpreferences="contextIsolation=yes"
            />
            <div
              className="webview-skeleton"
              data-hidden={isSurfaceReady}
              aria-hidden={isSurfaceReady}
            >
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="skeleton-post">
                  <div className="skeleton-avatar" />
                  <div className="skeleton-lines">
                    <div className="skeleton-line skeleton-line-short" />
                    <div className="skeleton-line skeleton-line-long" />
                    <div className="skeleton-line skeleton-line-mid" />
                  </div>
                </div>
              ))}
            </div>
            {loadError && (() => {
              const offlineError =
                isOffline ||
                loadError.code === -106 ||
                /INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED/i.test(
                  loadError.description
                );
              return (
                <div className="webview-error-overlay" role="alert">
                  <div className="webview-error-card" data-offline={offlineError}>
                    <div className="webview-error-icon">
                      {offlineError ? (
                        <WifiOff size={18} strokeWidth={1.7} />
                      ) : (
                        <AlertCircle size={18} strokeWidth={1.7} />
                      )}
                    </div>
                    <div className="webview-error-title">
                      {offlineError
                        ? 'オフラインのため読み込めません'
                        : loadError.code === -999
                          ? '表示プロセスが停止しました'
                          : 'ページを読み込めませんでした'}
                    </div>
                    <div className="webview-error-detail">
                      {offlineError
                        ? 'ネットワーク復帰時に自動で再読み込みします'
                        : loadError.code === -999
                          ? loadError.description
                          : `${loadError.description} (code ${loadError.code})`}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleReload}
                    >
                      <RefreshCw size={13} strokeWidth={1.75} />
                      <span>再試行</span>
                    </button>
                  </div>
                </div>
              );
            })()}
            <div
              className="column-zoom-hud"
              data-visible={zoomHudVisible}
              aria-live="polite"
            >
              {Math.round(zoomFactor * 100)}%
            </div>
          </>
          )
        ) : (
          <div className="webview-fallback">
            <strong>Electron WebView プレビュー枠</strong>
            <span>
              アカウント: <code>{account.name}</code> / Partition:{' '}
              <code>{account.partition}</code>
            </span>
            <span>
              URL: <code>{column.url}</code>
            </span>
            <span>
              状態: {column.readOnly ? '閲覧専用ロック ON' : '通常操作'} /{' '}
              {column.compactMode ? 'コンパクト表示' : '標準表示'}
            </span>
          </div>
        )}
      </div>

      {isResizing && (
        <div
          className="column-resize-hud"
          data-snapped={isSnapped}
          style={{ top: `${resizeHudY}px` }}
          aria-live="polite"
        >
          <span>{column.width}px</span>
          <span className="column-resize-hud-tier">
            {column.width < 380 ? '狭' : column.width <= 500 ? '標準' : '広'}
          </span>
        </div>
      )}

      <div
        className="column-resize-handle"
        data-resizing={isResizing}
        onPointerDown={handleResizePointerDown}
        title="ドラッグしてカラム幅を変更（40px刻みスナップ / Shiftで強制スナップ / Altで自由調整）"
      />

      {headerMenu && (
        <ColumnHeaderMenu
          x={headerMenu.x}
          y={headerMenu.y}
          readOnly={column.readOnly}
          isTempMuted={isTempMuted}
          zoomFactor={zoomFactor}
          isExpanded={isExpanded}
          onClose={() => setHeaderMenu(null)}
          onReload={handleReload}
          onDuplicate={() => onDuplicateColumn(column.id)}
          onToggleExpand={handleToggleExpand}
          onOpenFind={() => {
            setFindBarOpen(true);
            window.requestAnimationFrame(() => {
              findInputRef.current?.focus();
              findInputRef.current?.select();
            });
          }}
          onToggleReadOnly={() =>
            onUpdateColumn(column.id, { readOnly: !column.readOnly })
          }
          onToggleTempMute={() =>
            onUpdateColumn(column.id, {
              mutedUntil: isTempMuted ? null : Date.now() + 30 * 60 * 1000,
            })
          }
          onResetZoom={() => applyZoomFactor(1)}
          onOpenLoginWindow={() => {
            let currentUrl = column.url;
            try {
              const liveUrl = webviewRef.current?.getURL();
              if (liveUrl) {
                currentUrl = liveUrl;
              }
            } catch {
              // Fallback to column.url
            }
            onOpenLoginWindow(account, currentUrl);
          }}
          onOpenExternal={handleOpenExternal}
          onRemove={() => onRemoveColumn(column.id)}
        />
      )}

      {dotPopover && (
        <AccountHoverPopover
          account={account}
          unread={unreadCounts}
          statusLabel={column.readOnly ? '閲覧専用ロック中' : '通常操作'}
          x={dotPopover.x}
          y={dotPopover.y}
        />
      )}
      </section>
    </>
  );
}
