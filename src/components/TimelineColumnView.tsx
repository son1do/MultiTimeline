import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpToLine,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  ExternalLink,
  GripVertical,
  Lock,
  LockOpen,
  Mail,
  Minimize2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AccountProfile,
  AutoRefreshInterval,
  ColumnViewKind,
  NotificationFeedItem,
  ResolvedTheme,
  ServiceKind,
  TimelineColumn,
  UnreadCounts,
} from '../../shared/types';
import {
  ACCENT_COLORS,
  clampColumnZoom,
  COLUMN_ZOOM_STEP,
  getAccountService,
  getServiceViewPresets,
  MAX_COLUMN_ZOOM,
  MIN_COLUMN_ZOOM,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';
import type { ElectronWebViewElement } from '../types/webview';
import {
  buildCleanFilterScript,
  buildDetectPagePolarityScript,
  buildReadOnlyKeyGuardScript,
  CAN_SAFE_AUTO_REFRESH_SCRIPT,
  getCompactModeCss,
  getForcedSurfaceCss,
  getReadOnlyLockCss,
  getReadUnreadCountsScript,
  getUnifiedSurfaceCss,
  READ_NOTIFICATION_ITEMS_SCRIPT,
  SCROLL_TO_TOP_SCRIPT,
} from '../lib/webviewScripts';
import { ServiceGlyph } from './ServiceGlyph';

interface TimelineColumnViewProps {
  column: TimelineColumn;
  account: AccountProfile;
  unreadCounts: UnreadCounts;
  mutedKeywords: string[];
  resolvedTheme: ResolvedTheme;
  unifyBackgroundTheme: boolean;
  index: number;
  totalCount: number;
  isHidden: boolean;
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
  onFocusColumn: (columnId: string) => void;
  onUpdateColumn: (columnId: string, patch: Partial<TimelineColumn>) => void;
  onDuplicateColumn: (columnId: string) => void;
  onMoveColumn: (columnId: string, direction: -1 | 1) => void;
  onRemoveColumn: (columnId: string) => void;
  onResizeStateChange: (isResizing: boolean) => void;
  onReportUnreadCounts: (columnId: string, accountId: string, counts: UnreadCounts) => void;
  onReportNotificationItems: (
    columnId: string,
    accountId: string,
    items: NotificationFeedItem[] | null
  ) => void;
  onMarkAccountRead: (accountId: string, kind: 'notifications' | 'dm') => void;
  onDragStartColumn: (columnId: string) => void;
  onDragOverColumn: (columnId: string, edge: 'left' | 'right') => void;
  onDropColumn: (targetColumnId: string, edge: 'left' | 'right') => void;
  onDragEndColumn: () => void;
}

const MIN_COLUMN_WIDTH = 320;
const MAX_COLUMN_WIDTH = 760;
const SNAP_STEP_PX = 40;
const MAGNETIC_SNAP_THRESHOLD_PX = 6;

const AUTO_REFRESH_OPTIONS: Array<{ value: AutoRefreshInterval; label: string }> = [
  { value: 0, label: 'オフ' },
  { value: 60, label: '1分ごと' },
  { value: 180, label: '3分ごと' },
  { value: 300, label: '5分ごと' },
  { value: 600, label: '10分ごと' },
];

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  if (clamped < 60) {
    return `${clamped}秒`;
  }
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}分${String(secs).padStart(2, '0')}秒`;
}

function normalizeServiceUrl(
  raw: string,
  service: ServiceKind,
  instanceUrl?: string
): string {
  const trimmed = raw.trim();
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const fallback = getServiceViewPresets(service, instanceUrl).home.defaultUrl;
  if (!trimmed) {
    return fallback;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  return `${origin}/${trimmed}`;
}

const IGNORED_PATH_PREFIXES = new Set([
  'home',
  'notifications',
  'explore',
  'search',
  'messages',
  'compose',
  'settings',
  'feeds',
  'lists',
  'i',
]);

function extractPageHintFromUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const pathname = parsed.pathname.replace(/\/+$/, '');

    if (parsed.hostname === 'bsky.app' || parsed.hostname.endsWith('.bsky.app')) {
      if (pathname === '/search') {
        const q = parsed.searchParams.get('q')?.trim();
        return q ? `「${q}」` : null;
      }
      const profileMatch = pathname.match(/^\/profile\/([^/]+)(?:\/(post|feed|lists)\/([^/]+))?/);
      if (profileMatch) {
        const handle = profileMatch[1];
        const shortHandle = handle.endsWith('.bsky.social')
          ? handle.slice(0, -'.bsky.social'.length)
          : handle;
        if (profileMatch[2] === 'post') {
          return `@${shortHandle} · ポスト`;
        }
        if (profileMatch[2] === 'feed') {
          return `Feed · @${shortHandle}`;
        }
        if (profileMatch[2] === 'lists') {
          return `List · @${shortHandle}`;
        }
        return `@${shortHandle}`;
      }
      return null;
    }

    if (!parsed.hostname.endsWith('x.com') && !parsed.hostname.endsWith('twitter.com')) {
      return parsed.hostname;
    }
    if (pathname === '/search') {
      const q = parsed.searchParams.get('q')?.trim();
      return q ? `「${q}」` : null;
    }
    const listMatch = pathname.match(/^\/i\/lists\/(\d+)/);
    if (listMatch) {
      return `List #${listMatch[1].slice(-4)}`;
    }
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length >= 1 && !IGNORED_PATH_PREFIXES.has(segments[0].toLowerCase())) {
      if (segments[1]?.toLowerCase() === 'status') {
        return `@${segments[0]} · ポスト`;
      }
      return `@${segments[0]}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function TimelineColumnView({
  column,
  account,
  unreadCounts,
  mutedKeywords,
  resolvedTheme,
  unifyBackgroundTheme,
  index,
  totalCount,
  isHidden,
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
  onFocusColumn,
  onUpdateColumn,
  onDuplicateColumn,
  onMoveColumn,
  onRemoveColumn,
  onResizeStateChange,
  onReportUnreadCounts,
  onReportNotificationItems,
  onMarkAccountRead,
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
  const isDomReadyRef = useRef(false);
  const compactModeRef = useRef(column.compactMode);
  const readOnlyRef = useRef(column.readOnly);
  const mutedRef = useRef(Boolean(column.muted));
  const cleanModeRef = useRef(Boolean(column.cleanMode));
  const mutedKeywordsRef = useRef(mutedKeywords);
  const resolvedThemeRef = useRef(resolvedTheme);
  const unifyBackgroundThemeRef = useRef(unifyBackgroundTheme);
  const zoomFactor = clampColumnZoom(column.zoomFactor);
  const zoomFactorRef = useRef(zoomFactor);
  const zoomHudTimerRef = useRef<number | null>(null);
  const onUpdateColumnRef = useRef(onUpdateColumn);
  const styleSyncChainRef = useRef<Promise<void>>(Promise.resolve());

  compactModeRef.current = column.compactMode;
  readOnlyRef.current = column.readOnly;
  mutedRef.current = Boolean(column.muted);
  cleanModeRef.current = Boolean(column.cleanMode);
  mutedKeywordsRef.current = mutedKeywords;
  resolvedThemeRef.current = resolvedTheme;
  unifyBackgroundThemeRef.current = unifyBackgroundTheme;
  zoomFactorRef.current = zoomFactor;
  onUpdateColumnRef.current = onUpdateColumn;

  const [isLoading, setIsLoading] = useState(false);
  const [isSurfaceReady, setIsSurfaceReady] = useState(false);
  const [zoomHudVisible, setZoomHudVisible] = useState(false);
  const [roFlash, setRoFlash] = useState(false);
  const [dotPopover, setDotPopover] = useState<{ x: number; y: number } | null>(null);
  const [headerMenu, setHeaderMenu] = useState<{ x: number; y: number } | null>(null);
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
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
  const [isResizing, setIsResizing] = useState(false);
  const [resizeHudY, setResizeHudY] = useState(56);
  const [isSnapped, setIsSnapped] = useState(false);
  const [autoRefreshRemainingSec, setAutoRefreshRemainingSec] = useState<number | null>(
    null
  );
  const nextAutoRefreshAtRef = useRef<number | null>(null);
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

  const isElectronRuntime = Boolean(window.desktop);
  const accent = ACCENT_COLORS[account.color];
  const service = getAccountService(account);
  const servicePresets = getServiceViewPresets(service, account.instanceUrl);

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
        await webview.executeJavaScript(buildReadOnlyKeyGuardScript(readOnly, service));
      } catch {
        // Ignore transient script errors during navigation
      }

      try {
        await webview.executeJavaScript(
          buildCleanFilterScript(cleanModeRef.current, mutedKeywordsRef.current, service)
        );
      } catch {
        // Ignore transient script errors during navigation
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
        const items = (await webview.executeJavaScript(
          READ_NOTIFICATION_ITEMS_SCRIPT
        )) as NotificationFeedItem[] | null;
        if (items === null || Array.isArray(items)) {
          reportNotificationItemsRef.current(column.id, account.id, items);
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

    const fallbackRevealTimer = window.setTimeout(() => {
      setIsSurfaceReady(true);
    }, 5000);

    const handleStartLoading = () => {
      setIsLoading(true);
      setLoadError(null);
    };
    const handleStopLoading = () => {
      setIsLoading(false);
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
      setIsLoading(false);
      setIsSurfaceReady(true);
      setLoadError({
        code: failEvent.errorCode ?? -1,
        description: failEvent.errorDescription || 'ページの読み込みに失敗しました',
      });
    };

    const notifyReadIfOnInboxUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl);
        if (
          parsed.pathname.startsWith('/notifications') ||
          parsed.pathname.startsWith('/activity') ||
          parsed.pathname.startsWith('/my/notifications')
        ) {
          markReadRef.current(account.id, 'notifications');
        } else if (
          parsed.pathname.startsWith('/messages') ||
          parsed.pathname.startsWith('/conversations')
        ) {
          markReadRef.current(account.id, 'dm');
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    const handleDomReady = () => {
      isDomReadyRef.current = true;
      compactCssKeyRef.current = null;
      readOnlyCssKeyRef.current = null;
      surfaceCssKeyRef.current = null;
      appliedSurfaceSigRef.current = null;
      try {
        const currentUrl = webview.getURL();
        notifyReadIfOnInboxUrl(currentUrl);
        setPageHint(extractPageHintFromUrl(currentUrl));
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
      try {
        const currentUrl = webview.getURL();
        if (currentUrl) {
          setUrlDraft(currentUrl);
          setPageHint(extractPageHintFromUrl(currentUrl));
          notifyReadIfOnInboxUrl(currentUrl);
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

    webview.addEventListener('did-start-loading', handleStartLoading);
    webview.addEventListener('did-stop-loading', handleStopLoading);
    webview.addEventListener('did-fail-load', handleDidFailLoad);
    webview.addEventListener('dom-ready', handleDomReady);
    webview.addEventListener('page-title-updated', handlePageTitleUpdated);
    webview.addEventListener('did-navigate', handleDidNavigate);
    webview.addEventListener('did-navigate-in-page', handleDidNavigate);
    webview.addEventListener('found-in-page', handleFoundInPage);

    const pollTimer = window.setInterval(() => {
      void pollUnreadCounts();
    }, 8000);

    return () => {
      window.clearInterval(pollTimer);
      window.clearTimeout(fallbackRevealTimer);
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
      }
      webview.removeEventListener('did-start-loading', handleStartLoading);
      webview.removeEventListener('did-stop-loading', handleStopLoading);
      webview.removeEventListener('did-fail-load', handleDidFailLoad);
      webview.removeEventListener('dom-ready', handleDomReady);
      webview.removeEventListener('page-title-updated', handlePageTitleUpdated);
      webview.removeEventListener('did-navigate', handleDidNavigate);
      webview.removeEventListener('did-navigate-in-page', handleDidNavigate);
      webview.removeEventListener('found-in-page', handleFoundInPage);
    };
  }, [isElectronRuntime, column.id, account.id]);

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
        buildCleanFilterScript(Boolean(column.cleanMode), mutedKeywords, service)
      )
      .catch(() => {});
  }, [column.cleanMode, mutedKeywords, service, isElectronRuntime]);

  useEffect(() => {
    if (onlineRecoverSignal === 0 || !isElectronRuntime || !loadErrorRef.current) {
      return;
    }
    const webview = webviewRef.current;
    if (!webview) {
      return;
    }
    setLoadError(null);
    try {
      webview.reload();
    } catch {
      // Ignore transient reload error
    }
  }, [onlineRecoverSignal, isElectronRuntime]);

  useEffect(() => {
    if (reloadSignal === 0) {
      return;
    }
    setLoadError(null);
    setIsSurfaceReady(false);
    if (column.autoRefreshSec > 0) {
      nextAutoRefreshAtRef.current = Date.now() + column.autoRefreshSec * 1000;
      setAutoRefreshRemainingSec(column.autoRefreshSec);
    }
    webviewRef.current?.reload();
  }, [reloadSignal, column.autoRefreshSec]);

  useEffect(() => {
    if (safeReloadSignal === 0 || !isElectronRuntime) {
      return;
    }
    const webview = webviewRef.current;
    if (!webview || !isDomReadyRef.current) {
      return;
    }
    void webview
      .executeJavaScript(CAN_SAFE_AUTO_REFRESH_SCRIPT)
      .then((canRefresh) => {
        if (canRefresh === true) {
          webview.reload();
        }
      })
      .catch(() => {});
  }, [safeReloadSignal, isElectronRuntime]);

  useEffect(() => {
    if (scrollTopSignal === 0) {
      return;
    }
    void webviewRef.current?.executeJavaScript(SCROLL_TO_TOP_SCRIPT).catch(() => {});
  }, [scrollTopSignal]);

  useEffect(() => {
    if (column.autoRefreshSec <= 0) {
      nextAutoRefreshAtRef.current = null;
      setAutoRefreshRemainingSec(null);
      return;
    }

    const intervalMs = column.autoRefreshSec * 1000;
    nextAutoRefreshAtRef.current = Date.now() + intervalMs;
    setAutoRefreshRemainingSec(column.autoRefreshSec);

    const timer = window.setInterval(() => {
      const targetAt = nextAutoRefreshAtRef.current;
      if (targetAt === null) {
        return;
      }
      const remaining = Math.ceil((targetAt - Date.now()) / 1000);
      if (remaining > 0) {
        setAutoRefreshRemainingSec(remaining);
        return;
      }

      nextAutoRefreshAtRef.current = Date.now() + intervalMs;
      setAutoRefreshRemainingSec(column.autoRefreshSec);

      if (!isElectronRuntime) {
        return;
      }
      const webview = webviewRef.current;
      if (!webview || !isDomReadyRef.current) {
        return;
      }
      void webview
        .executeJavaScript(CAN_SAFE_AUTO_REFRESH_SCRIPT)
        .then((canRefresh) => {
          if (canRefresh === true) {
            webview.reload();
          }
        })
        .catch(() => {});
    }, 1000);

    return () => window.clearInterval(timer);
  }, [column.autoRefreshSec, isElectronRuntime]);

  const navigateTo = (targetUrl: string, viewKind?: ColumnViewKind) => {
    const normalized = normalizeServiceUrl(targetUrl, service, account.instanceUrl);
    onUpdateColumn(column.id, {
      url: normalized,
      ...(viewKind ? { viewKind, title: servicePresets[viewKind].label } : {}),
    });
    setUrlDraft(normalized);
    if (webviewRef.current && isElectronRuntime) {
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

  const handleReload = () => {
    setLoadError(null);
    setIsSurfaceReady(false);
    if (column.autoRefreshSec > 0) {
      nextAutoRefreshAtRef.current = Date.now() + column.autoRefreshSec * 1000;
      setAutoRefreshRemainingSec(column.autoRefreshSec);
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

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = column.width;
    const columnRect = event.currentTarget.parentElement?.getBoundingClientRect();
    const updateHudY = (clientY: number) => {
      if (!columnRect) {
        return;
      }
      const relativeY = clientY - columnRect.top;
      const clampedY = Math.max(46, Math.min(columnRect.height - 32, relativeY));
      setResizeHudY(Math.round(clampedY));
    };

    updateHudY(event.clientY);
    setIsSnapped(startWidth % SNAP_STEP_PX === 0);
    setIsResizing(true);
    onResizeStateChange(true);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      updateHudY(moveEvent.clientY);
      const rawWidth = Math.min(
        MAX_COLUMN_WIDTH,
        Math.max(MIN_COLUMN_WIDTH, Math.round(startWidth + (moveEvent.clientX - startX)))
      );

      let nextWidth = rawWidth;
      let snapped = false;

      if (moveEvent.shiftKey) {
        nextWidth = Math.min(
          MAX_COLUMN_WIDTH,
          Math.max(
            MIN_COLUMN_WIDTH,
            Math.round(rawWidth / SNAP_STEP_PX) * SNAP_STEP_PX
          )
        );
        snapped = true;
      } else if (!moveEvent.altKey) {
        const nearest = Math.round(rawWidth / SNAP_STEP_PX) * SNAP_STEP_PX;
        if (
          nearest >= MIN_COLUMN_WIDTH &&
          nearest <= MAX_COLUMN_WIDTH &&
          Math.abs(rawWidth - nearest) <= MAGNETIC_SNAP_THRESHOLD_PX
        ) {
          nextWidth = nearest;
          snapped = true;
        }
      }

      setIsSnapped(snapped);
      onUpdateColumn(column.id, { width: nextWidth });
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      setIsSnapped(false);
      onResizeStateChange(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleSectionDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const edge: 'left' | 'right' =
      event.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
    onDragOverColumn(column.id, edge);
  };

  const handleSectionDrop = (event: React.DragEvent<HTMLElement>) => {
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

  const runFindInPage = (
    query: string,
    options?: { forward?: boolean; findNext?: boolean }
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

  return (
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
      data-readonly={column.readOnly}
      data-ro-flash={roFlash}
      data-settings-open={settingsOpen}
      data-highlighted={isHighlighted}
      data-removing={isRemoving}
      data-dragging={isDragging}
      data-drop-edge={dropEdge ?? undefined}
      onPointerDown={() => onFocusColumn(column.id)}
      onDragOver={handleSectionDragOver}
      onDrop={handleSectionDrop}
      aria-label={`${account.name} - ${column.title}`}
    >
      <div
        className="column-accent-bar"
        style={{ backgroundColor: accent.hex }}
      />

      <header className="column-header" onContextMenu={handleHeaderContextMenu}>
        <div className="column-identity">
          <span
            className="column-drag-handle"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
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

          {pageHint && (
            <span className="column-page-hint" title={pageHint}>
              {pageHint}
            </span>
          )}

          {column.readOnly && (
            <span className="readonly-tag" title="誤爆防止のため閲覧専用ロック中">
              RO
            </span>
          )}

          {unreadCounts.notifications > 0 && (
            <button
              key={`notif-${notifPulseRef.current}`}
              type="button"
              className="unread-pill"
              data-pulse={notifPulseRef.current > 0}
              onClick={() => handleViewChange('notifications')}
              title={`未読通知 ${unreadCounts.notifications} 件（クリックで通知を表示）`}
              aria-label={`未読通知 ${unreadCounts.notifications} 件`}
            >
              <Bell size={10} strokeWidth={2} />
              <span>{unreadCounts.notifications > 99 ? '99+' : unreadCounts.notifications}</span>
            </button>
          )}

          {unreadCounts.dm > 0 && (
            <button
              key={`dm-${dmPulseRef.current}`}
              type="button"
              className="unread-pill"
              data-pulse={dmPulseRef.current > 0}
              onClick={() => handleViewChange('messages')}
              title={`未読DM ${unreadCounts.dm} 件（クリックでDMを表示）`}
              aria-label={`未読DM ${unreadCounts.dm} 件`}
            >
              <Mail size={10} strokeWidth={2} />
              <span>{unreadCounts.dm > 99 ? '99+' : unreadCounts.dm}</span>
            </button>
          )}
        </div>

        <div className="column-actions">
          <div className="column-secondary-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={handleGoBack}
              title="戻る"
              aria-label="戻る"
            >
              <ChevronLeft size={14} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={handleScrollTop}
              title="先頭へスクロール"
              aria-label="先頭へスクロール"
            >
              <ArrowUpToLine size={13} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={handleReload}
              title={
                autoRefreshRemainingSec !== null
                  ? `再読み込み（次回自動更新まで残り ${formatCountdown(autoRefreshRemainingSec)}）`
                  : '再読み込み'
              }
              aria-label="再読み込み"
            >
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
        <div className="column-find-bar" role="search" aria-label="カラム内テキスト検索">
          <Search size={12} strokeWidth={1.85} className="column-find-icon" />
          <input
            ref={findInputRef}
            type="text"
            className="column-find-input"
            value={findQuery}
            placeholder="カラム内を検索…"
            onChange={(e) => {
              const next = e.target.value;
              setFindQuery(next);
              runFindInPage(next, { forward: true, findNext: false });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                closeFindBar();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runFindInPage(findQuery, {
                  forward: !e.shiftKey,
                  findNext: true,
                });
              }
            }}
          />
          {findQuery.trim().length > 0 && (
            <span className="column-find-count">
              {findResult.total > 0
                ? `${findResult.active} / ${findResult.total}`
                : '0 件'}
            </span>
          )}
          <button
            type="button"
            className="icon-btn"
            disabled={!findQuery.trim()}
            onClick={() =>
              runFindInPage(findQuery, { forward: false, findNext: true })
            }
            title="前へ (Shift+Enter)"
            aria-label="前の一致へ"
          >
            <ChevronUp size={13} strokeWidth={1.85} />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!findQuery.trim()}
            onClick={() =>
              runFindInPage(findQuery, { forward: true, findNext: true })
            }
            title="次へ (Enter)"
            aria-label="次の一致へ"
          >
            <ChevronDown size={13} strokeWidth={1.85} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={closeFindBar}
            title="検索を閉じる (Esc)"
            aria-label="検索を閉じる"
          >
            <X size={13} strokeWidth={1.85} />
          </button>
        </div>
      )}

      <div
        className="column-settings-accordion"
        data-open={settingsOpen}
        aria-hidden={!settingsOpen}
      >
        <div className="column-settings-inner">
          <div className="column-settings-bar">
            <form
              className="column-url-form"
              onSubmit={(e) => {
                e.preventDefault();
                navigateTo(urlDraft, 'custom');
              }}
            >
              <input
                type="text"
                className="text-input"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder={`${normalizeInstanceOrigin(service, account.instanceUrl)}/...`}
                aria-label="カスタムURL"
                tabIndex={settingsOpen ? 0 : -1}
              />
              <button
                type="submit"
                className="btn"
                tabIndex={settingsOpen ? 0 : -1}
              >
                移動
              </button>
            </form>

            <div className="column-settings-row">
              <span className="column-settings-label">
                自動更新
                {autoRefreshRemainingSec !== null && (
                  <>
                    {' '}
                    <span className="mono-value">
                      （残り {formatCountdown(autoRefreshRemainingSec)}）
                    </span>
                  </>
                )}
              </span>
              <select
                className="select-input"
                value={column.autoRefreshSec}
                tabIndex={settingsOpen ? 0 : -1}
                onChange={(e) =>
                  onUpdateColumn(column.id, {
                    autoRefreshSec: Number(e.target.value) as AutoRefreshInterval,
                  })
                }
              >
                {AUTO_REFRESH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="column-settings-row">
              <label className="checkbox-row" style={{ fontSize: '11.5px' }}>
                <input
                  type="checkbox"
                  checked={Boolean(column.cleanMode)}
                  tabIndex={settingsOpen ? 0 : -1}
                  onChange={(e) =>
                    onUpdateColumn(column.id, { cleanMode: e.target.checked })
                  }
                />
                <span>クリーン表示（広告・ミュートワード非表示）</span>
              </label>
            </div>

            <div className="column-settings-row">
              <span className="column-settings-label">ズーム</span>
              <div className="column-zoom-controls">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => applyZoomFactor(zoomFactor - COLUMN_ZOOM_STEP)}
                  disabled={zoomFactor <= MIN_COLUMN_ZOOM}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="縮小 (-5%)"
                  aria-label="縮小"
                >
                  <Minus size={12} strokeWidth={1.9} />
                </button>
                <input
                  type="range"
                  className="column-zoom-range"
                  min={Math.round(MIN_COLUMN_ZOOM * 100)}
                  max={Math.round(MAX_COLUMN_ZOOM * 100)}
                  step={Math.round(COLUMN_ZOOM_STEP * 100)}
                  value={Math.round(zoomFactor * 100)}
                  tabIndex={settingsOpen ? 0 : -1}
                  aria-label="カラムズーム倍率"
                  onChange={(e) => applyZoomFactor(Number(e.target.value) / 100)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => applyZoomFactor(zoomFactor + COLUMN_ZOOM_STEP)}
                  disabled={zoomFactor >= MAX_COLUMN_ZOOM}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="拡大 (+5%)"
                  aria-label="拡大"
                >
                  <Plus size={12} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  className="column-zoom-reset"
                  data-modified={zoomFactor !== 1}
                  onClick={() => applyZoomFactor(1)}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="クリックで 100% にリセット（Ctrl+ホイールでも変更可能）"
                >
                  {Math.round(zoomFactor * 100)}%
                </button>
              </div>
            </div>

            <div className="column-settings-row">
              <span className="column-settings-label">
                幅 <span className="mono-value">{column.width}px</span>
              </span>
              <div className="column-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onMoveColumn(column.id, -1)}
                  disabled={index === 0}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="左へ移動"
                  aria-label="左へ移動"
                >
                  <ArrowLeft size={14} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onMoveColumn(column.id, 1)}
                  disabled={index === totalCount - 1}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="右へ移動"
                  aria-label="右へ移動"
                >
                  <ArrowRight size={14} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleOpenExternal}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="外部ブラウザで開く"
                  aria-label="外部ブラウザで開く"
                >
                  <ExternalLink size={14} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onRemoveColumn(column.id)}
                  tabIndex={settingsOpen ? 0 : -1}
                  title="このカラムを削除"
                  aria-label="このカラムを削除"
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="webview-frame">
        {isElectronRuntime ? (
          <>
            <webview
              ref={webviewRef}
              className="webview-element"
              data-ready={isSurfaceReady}
              src={initialUrlRef.current}
              partition={account.partition}
              allowpopups={true}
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
                        : 'ページを読み込めませんでした'}
                    </div>
                    <div className="webview-error-detail">
                      {offlineError
                        ? 'ネットワーク復帰時に自動で再読み込みします'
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
          {column.width}px
        </div>
      )}

      <div
        className="column-resize-handle"
        data-resizing={isResizing}
        onPointerDown={handleResizePointerDown}
        title="ドラッグしてカラム幅を変更（40px刻みスナップ / Shiftで強制スナップ / Altで自由調整）"
      />

      {headerMenu && (
        <div
          className="column-context-menu"
          style={{ left: `${headerMenu.x}px`, top: `${headerMenu.y}px` }}
          role="menu"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              handleReload();
            }}
          >
            <RefreshCw size={12} strokeWidth={1.8} />
            <span>再読み込み</span>
          </button>
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              onDuplicateColumn(column.id);
            }}
          >
            <Copy size={12} strokeWidth={1.8} />
            <span>このカラムを複製</span>
          </button>
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              setFindBarOpen(true);
              window.requestAnimationFrame(() => {
                findInputRef.current?.focus();
                findInputRef.current?.select();
              });
            }}
          >
            <Search size={12} strokeWidth={1.8} />
            <span>カラム内を検索 (Ctrl+F)</span>
          </button>
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              onUpdateColumn(column.id, { readOnly: !column.readOnly });
            }}
          >
            {column.readOnly ? (
              <LockOpen size={12} strokeWidth={1.8} />
            ) : (
              <Lock size={12} strokeWidth={1.8} />
            )}
            <span>
              {column.readOnly ? '閲覧専用ロックを解除' : '閲覧専用ロックを有効化'}
            </span>
          </button>
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            disabled={zoomFactor === 1}
            onClick={() => {
              setHeaderMenu(null);
              applyZoomFactor(1);
            }}
          >
            <Minimize2 size={12} strokeWidth={1.8} />
            <span>ズームを 100% に戻す</span>
          </button>
          <button
            type="button"
            className="column-context-item"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              handleOpenExternal();
            }}
          >
            <ExternalLink size={12} strokeWidth={1.8} />
            <span>外部ブラウザで開く</span>
          </button>
          <div className="column-context-divider" role="separator" />
          <button
            type="button"
            className="column-context-item column-context-item-danger"
            role="menuitem"
            onClick={() => {
              setHeaderMenu(null);
              onRemoveColumn(column.id);
            }}
          >
            <Trash2 size={12} strokeWidth={1.8} />
            <span>このカラムを削除</span>
          </button>
        </div>
      )}

      {dotPopover && (
        <div
          className="account-hover-popover"
          style={{ left: `${dotPopover.x}px`, top: `${dotPopover.y}px` }}
          role="tooltip"
        >
          <div className="account-hover-popover-top">
            <span className="color-dot" style={{ backgroundColor: accent.hex }} />
            <ServiceGlyph service={service} size={11} />
            <span className="account-hover-popover-name">{account.name}</span>
            <span className="account-hover-popover-service">
              {SERVICE_META[service].label}
            </span>
          </div>
          {account.handle && (
            <div className="account-hover-popover-handle">@{account.handle}</div>
          )}
          <div className="account-hover-popover-meta">
            <span>
              {unreadCounts.notifications + unreadCounts.dm > 0
                ? `未読: 通知 ${unreadCounts.notifications} / DM ${unreadCounts.dm}`
                : '未読なし'}
            </span>
            <span>{column.readOnly ? '閲覧専用ロック中' : '通常操作'}</span>
          </div>
        </div>
      )}
    </section>
  );
}
