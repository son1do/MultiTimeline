import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Bell,
  BellOff,
  Bookmark,
  CheckCheck,
  Columns3,
  Keyboard,
  Layers,
  Monitor,
  Moon,
  PenSquare,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import type {
  AccountProfile,
  ThemeMode,
  UnreadCounts,
  WorkspacePreset,
} from '../../shared/types';
import {
  ACCENT_COLORS,
  getAccountService,
  SERVICE_META,
  THEME_META,
} from '../../shared/types';
import { AccountHoverPopover } from './AccountHoverPopover';
import { ServiceGlyph } from './ServiceGlyph';

interface TopBarProps {
  presets: WorkspacePreset[];
  activePresetId: string;
  accounts: AccountProfile[];
  unreadByAccount: Record<string, UnreadCounts>;
  visibleColumnCount: number;
  hiddenAccountIds: string[];
  theme: ThemeMode;
  minimizeToTray: boolean;
  alwaysOnTop: boolean;
  onSelectPreset: (presetId: string) => void;
  onOpenPresetManager: () => void;
  onToggleAccountVisibility: (accountId: string) => void;
  onSoloAccount: (accountId: string) => void;
  onShowAllAccounts: () => void;
  onJumpToAccountUnread: (accountId: string) => void;
  onReloadAll: () => void;
  onScrollAllTop: () => void;
  onEqualizeColumnWidths: () => void;
  onOpenCrossSearch: () => void;
  onOpenQuickPost: () => void;
  onOpenAddColumn: () => void;
  onOpenAccountManager: () => void;
  notificationHistoryUnreadCount: number;
  isNotificationHistoryOpen: boolean;
  readLaterCount: number;
  readLaterOpen: boolean;
  onToggleReadLater: () => void;
  onOpenNotificationHistory: () => void;
  onMarkAllRead: () => void;
  dndUntil: number | null;
  dndActive: boolean;
  onSetDnd: (mode: 'off' | '30m' | '60m' | 'manual') => void;
  onOpenSettings: () => void;
  onOpenShortcutsHelp: () => void;
  onToggleMinimizeToTray: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  presets,
  activePresetId,
  accounts,
  unreadByAccount,
  visibleColumnCount,
  hiddenAccountIds,
  theme,
  minimizeToTray,
  alwaysOnTop,
  onSelectPreset,
  onOpenPresetManager,
  onToggleAccountVisibility,
  onSoloAccount,
  onShowAllAccounts,
  onJumpToAccountUnread,
  onReloadAll,
  onScrollAllTop,
  onEqualizeColumnWidths,
  onOpenCrossSearch,
  onOpenQuickPost,
  onOpenAddColumn,
  onOpenAccountManager,
  notificationHistoryUnreadCount,
  isNotificationHistoryOpen,
  readLaterCount,
  readLaterOpen,
  onToggleReadLater,
  onOpenNotificationHistory,
  onMarkAllRead,
  dndUntil,
  dndActive,
  onSetDnd,
  onOpenSettings,
  onOpenShortcutsHelp,
  onToggleMinimizeToTray,
  onToggleAlwaysOnTop,
  onToggleTheme,
}: TopBarProps) {
  const presetStripRef = useRef<HTMLDivElement | null>(null);
  const accountStripRef = useRef<HTMLElement | null>(null);
  const [accountStripFade, setAccountStripFade] = useState({ left: false, right: false });
  const [presetIndicator, setPresetIndicator] = useState({
    left: 0,
    width: 0,
    visible: false,
  });
  const [hoveredAccountCard, setHoveredAccountCard] = useState<{
    account: AccountProfile;
    unread: UnreadCounts;
    isVisible: boolean;
    x: number;
    y: number;
  } | null>(null);
  const hoverCardTimerRef = useRef<number | null>(null);
  const [dndMenuOpen, setDndMenuOpen] = useState(false);
  const dndMenuRef = useRef<HTMLDivElement | null>(null);
  const prevTotalsRef = useRef<Record<string, number>>({});
  const pulseTickRef = useRef<Record<string, number>>({});
  const prevBellUnreadRef = useRef<number | null>(null);
  const bellRingTickRef = useRef<number>(0);

  const scheduleAccountPopover = (
    event: React.MouseEvent<HTMLElement>,
    account: AccountProfile,
    unread: UnreadCounts,
    isVisible: boolean
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - 236));
    const y = rect.bottom + 6;
    if (hoverCardTimerRef.current !== null) {
      window.clearTimeout(hoverCardTimerRef.current);
    }
    hoverCardTimerRef.current = window.setTimeout(() => {
      hoverCardTimerRef.current = null;
      setHoveredAccountCard({ account, unread, isVisible, x, y });
    }, 260);
  };

  const clearAccountPopover = () => {
    if (hoverCardTimerRef.current !== null) {
      window.clearTimeout(hoverCardTimerRef.current);
      hoverCardTimerRef.current = null;
    }
    setHoveredAccountCard(null);
  };

  useEffect(() => {
    const handleDismiss = () => {
      clearAccountPopover();
    };
    window.addEventListener('blur', handleDismiss);
    window.addEventListener('keydown', handleDismiss);
    return () => {
      window.removeEventListener('blur', handleDismiss);
      window.removeEventListener('keydown', handleDismiss);
      if (hoverCardTimerRef.current !== null) {
        window.clearTimeout(hoverCardTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!dndMenuOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (dndMenuRef.current && !dndMenuRef.current.contains(event.target as Node)) {
        setDndMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDndMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dndMenuOpen]);

  const dndRemainingLabel = (() => {
    if (!dndActive) {
      return null;
    }
    if (dndUntil === -1) {
      return '手動';
    }
    if (typeof dndUntil === 'number' && dndUntil > 0) {
      const mins = Math.max(1, Math.ceil((dndUntil - Date.now()) / 60_000));
      return `${mins}分`;
    }
    return '休止中';
  })();

  let totalAccountUnread = 0;
  for (const account of accounts) {
    const unread = unreadByAccount[account.id] ?? { notifications: 0, dm: 0 };
    const total = unread.notifications + unread.dm;
    totalAccountUnread += total;
    const prev = prevTotalsRef.current[account.id];
    if (prev !== undefined && total > prev) {
      pulseTickRef.current[account.id] = (pulseTickRef.current[account.id] ?? 0) + 1;
    }
    prevTotalsRef.current[account.id] = total;
  }
  const hasAnyUnread = totalAccountUnread > 0 || notificationHistoryUnreadCount > 0;
  const combinedBellUnread = totalAccountUnread + notificationHistoryUnreadCount;
  if (
    prevBellUnreadRef.current !== null &&
    combinedBellUnread > prevBellUnreadRef.current
  ) {
    bellRingTickRef.current += 1;
  }
  prevBellUnreadRef.current = combinedBellUnread;

  const updatePresetIndicator = useCallback(() => {
    const strip = presetStripRef.current;
    if (!strip || !activePresetId) {
      setPresetIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const activeTab = strip.querySelector(
      `[data-preset-id="${activePresetId}"]`
    ) as HTMLElement | null;
    if (!activeTab) {
      setPresetIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const nextLeft = activeTab.offsetLeft;
    const nextWidth = activeTab.offsetWidth;
    setPresetIndicator((prev) =>
      prev.visible && prev.left === nextLeft && prev.width === nextWidth
        ? prev
        : { left: nextLeft, width: nextWidth, visible: true }
    );
  }, [activePresetId]);

  useEffect(() => {
    const strip = presetStripRef.current;
    if (!strip || !activePresetId) {
      return;
    }
    const activeTab = strip.querySelector(`[data-preset-id="${activePresetId}"]`);
    activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    updatePresetIndicator();
    const rafId = window.requestAnimationFrame(() => updatePresetIndicator());
    const observer = new ResizeObserver(() => updatePresetIndicator());
    observer.observe(strip);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [activePresetId, presets, updatePresetIndicator]);

  const updateAccountStripFade = useCallback(() => {
    const strip = accountStripRef.current;
    if (!strip) {
      return;
    }
    const left = strip.scrollLeft > 2;
    const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2;
    setAccountStripFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  useEffect(() => {
    const strip = accountStripRef.current;
    if (!strip) {
      return;
    }
    updateAccountStripFade();
    const handleStripScroll = () => {
      updateAccountStripFade();
      clearAccountPopover();
    };
    const handleStripWheel = (event: WheelEvent) => {
      if (
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        strip.scrollWidth > strip.clientWidth
      ) {
        event.preventDefault();
        strip.scrollLeft += event.deltaY;
      }
    };
    const observer = new ResizeObserver(() => updateAccountStripFade());
    observer.observe(strip);
    strip.addEventListener('scroll', handleStripScroll, { passive: true });
    strip.addEventListener('wheel', handleStripWheel, { passive: false });
    return () => {
      observer.disconnect();
      strip.removeEventListener('scroll', handleStripScroll);
      strip.removeEventListener('wheel', handleStripWheel);
    };
  }, [updateAccountStripFade, accounts, unreadByAccount, hiddenAccountIds]);

  useEffect(() => {
    const strip = presetStripRef.current;
    if (!strip) {
      return;
    }
    const handlePresetWheel = (event: WheelEvent) => {
      if (
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        strip.scrollWidth > strip.clientWidth
      ) {
        event.preventDefault();
        strip.scrollLeft += event.deltaY;
      }
    };
    strip.addEventListener('wheel', handlePresetWheel, { passive: false });
    return () => {
      strip.removeEventListener('wheel', handlePresetWheel);
    };
  }, []);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <span className="brand-title">MultiTimeline</span>
        </div>

        <div
          ref={presetStripRef}
          className="preset-strip"
          role="tablist"
          aria-label="ワークスペースプリセット"
        >
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={preset.id === activePresetId}
              className="preset-tab"
              data-preset-id={preset.id}
              data-active={preset.id === activePresetId}
              onClick={() => onSelectPreset(preset.id)}
              title={`${preset.name}（${preset.columns.length}カラム）`}
            >
              <span>{preset.name}</span>
            </button>
          ))}
          <span
            className="preset-tab-indicator"
            data-visible={presetIndicator.visible}
            style={{
              transform: `translateX(${presetIndicator.left}px)`,
              width: `${presetIndicator.width}px`,
            }}
            aria-hidden="true"
          />
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenPresetManager}
            title="プリセットの作成・編集・削除"
            aria-label="プリセット管理"
          >
            <Layers size={14} strokeWidth={1.75} />
          </button>
        </div>

        <div className="topbar-divider" />

        <div className="account-strip-wrap">
          <div
            className="strip-edge-fade strip-edge-fade-left"
            data-visible={accountStripFade.left}
            aria-hidden="true"
          />
          <div
            className="strip-edge-fade strip-edge-fade-right"
            data-visible={accountStripFade.right}
            aria-hidden="true"
          />
          <nav
            ref={accountStripRef}
            className="account-strip"
            aria-label="アカウント表示切替"
          >
          <button
            type="button"
            className="account-pill"
            data-active={hiddenAccountIds.length === 0}
            onClick={onShowAllAccounts}
            title={
              hiddenAccountIds.length > 0
                ? `全アカウントを表示（${hiddenAccountIds.length} 件非表示中）`
                : '全アカウントを表示'
            }
          >
            <span>すべて</span>
          </button>
          {accounts.map((account) => {
            const isVisible = !hiddenAccountIds.includes(account.id);
            const unread = unreadByAccount[account.id] ?? { notifications: 0, dm: 0 };
            const totalUnread = unread.notifications + unread.dm;
            const svc = getAccountService(account);
            const accountTitle = `[${SERVICE_META[svc].label}] ${
              account.handle ? `${account.name} (@${account.handle})` : account.name
            }`;
            const unreadDetailParts: string[] = [];
            if (unread.notifications > 0) {
              unreadDetailParts.push(`通知 ${unread.notifications}件`);
            }
            if (unread.dm > 0) {
              unreadDetailParts.push(`DM ${unread.dm}件`);
            }
            const unreadTooltip = `${account.name}: ${unreadDetailParts.join(' / ')} — クリックで該当カラムへ移動`;

            const isSolo =
              accounts.length > 1 &&
              isVisible &&
              hiddenAccountIds.length === accounts.length - 1;

            return (
              <div
                key={account.id}
                className="account-chip-group"
                data-active={isVisible}
                data-hidden-account={!isVisible}
                data-solo={isSolo || undefined}
              >
                <button
                  type="button"
                  className="account-pill"
                  data-active={isVisible}
                  data-solo={isSolo || undefined}
                  aria-pressed={isVisible}
                  onClick={(e) => {
                    clearAccountPopover();
                    if (e.altKey) {
                      onSoloAccount(account.id);
                    } else {
                      onToggleAccountVisibility(account.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearAccountPopover();
                    onSoloAccount(account.id);
                  }}
                  onMouseEnter={(e) =>
                    scheduleAccountPopover(e, account, unread, isVisible)
                  }
                  onMouseLeave={clearAccountPopover}
                  aria-label={
                    isSolo
                      ? `${accountTitle} を単独表示中（右クリックまたは Alt+クリックで元に戻す）`
                      : isVisible
                        ? `${accountTitle} を非表示にする（右クリックまたは Alt+クリックで単独表示）`
                        : `${accountTitle} を表示する（右クリックまたは Alt+クリックで単独表示）`
                  }
                >
                  <span
                    className="color-dot"
                    style={{
                      backgroundColor: (ACCENT_COLORS[account.color] ?? ACCENT_COLORS.cobalt).hex,
                    }}
                  />
                  <ServiceGlyph
                    service={svc}
                    size={12}
                    className="account-pill-glyph"
                  />
                </button>
                {totalUnread > 0 && (
                  <button
                    key={`badge-${account.id}-${pulseTickRef.current[account.id] ?? 0}`}
                    type="button"
                    className="account-unread-badge"
                    data-pulse={(pulseTickRef.current[account.id] ?? 0) > 0}
                    onClick={() => onJumpToAccountUnread(account.id)}
                    title={unreadTooltip}
                    aria-label={unreadTooltip}
                  >
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </button>
                )}
              </div>
            );
          })}
          </nav>
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="icon-btn"
          onClick={onEqualizeColumnWidths}
          disabled={visibleColumnCount === 0}
          title="表示中カラムの幅を均等に揃える（再クリックで 440px に統一）"
          aria-label="カラム幅を均等に揃える"
        >
          <Columns3 size={15} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onScrollAllTop}
          title="全カラムを先頭へ戻す"
          aria-label="全カラムを先頭へ戻す"
        >
          <ArrowUpToLine size={15} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onReloadAll}
          title="全カラムを再読み込み"
          aria-label="全カラムを再読み込み"
        >
          <RefreshCw size={15} strokeWidth={1.75} />
        </button>

        <div className="topbar-divider" />

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenCrossSearch}
          disabled={accounts.length === 0}
          title="クロスサービス一括検索 (Ctrl+K)"
          aria-label="クロスサービス一括検索"
        >
          <Search size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenQuickPost}
          disabled={accounts.length === 0}
          title="クイックポスト / クロスポスト (Ctrl+Shift+P)"
          aria-label="投稿"
        >
          <PenSquare size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenAccountManager}
          title="アカウント管理"
          aria-label="アカウント管理"
        >
          <Users size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn icon-btn-primary"
          onClick={onOpenAddColumn}
          disabled={accounts.length === 0}
          title="カラム追加 (Ctrl+N)"
          aria-label="カラム追加"
        >
          <Plus size={15} strokeWidth={2} />
        </button>

        <button
          type="button"
          className="icon-btn"
          data-active={minimizeToTray}
          onClick={onToggleMinimizeToTray}
          title={
            minimizeToTray
              ? 'トレイ常駐 ON（×ボタンでバックグラウンド常駐）'
              : 'トレイ常駐 OFF（×ボタンで終了）'
          }
          aria-label="トレイ常駐モード切替"
        >
          <ArrowDownToLine size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn icon-btn-with-badge"
          data-active={readLaterOpen}
          onClick={onToggleReadLater}
          title={
            readLaterCount > 0
              ? `あとで読む（${readLaterCount} 件保存中）`
              : 'あとで読むクリッピングを開く'
          }
          aria-label="あとで読むクリッピングを開閉"
        >
          <Bookmark size={14} strokeWidth={1.75} />
          {readLaterCount > 0 && (
            <span className="icon-btn-badge">
              {readLaterCount > 99 ? '99+' : readLaterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          disabled={!hasAnyUnread}
          onClick={onMarkAllRead}
          title={
            hasAnyUnread
              ? '全アカウントの未読通知・DM と履歴をすべて既読にする'
              : '未読通知はありません'
          }
          aria-label="すべての通知を既読にする"
        >
          <CheckCheck size={14} strokeWidth={1.85} />
        </button>

        <div className="dnd-menu-wrap" ref={dndMenuRef}>
          <button
            type="button"
            className={dndActive ? 'dnd-pill-btn' : 'icon-btn'}
            data-active={dndActive}
            aria-haspopup="menu"
            aria-expanded={dndMenuOpen}
            onClick={() => setDndMenuOpen((prev) => !prev)}
            title={
              dndActive
                ? dndUntil === -1
                  ? 'おやすみモード ON（手動解除まで通知停止）'
                  : `おやすみモード ON（残り約 ${dndRemainingLabel}）`
                : 'おやすみモード（デスクトップ通知を一時停止）'
            }
            aria-label="おやすみモード設定"
          >
            <BellOff size={13} strokeWidth={1.85} />
            {dndActive && dndRemainingLabel && (
              <span className="dnd-pill-label">{dndRemainingLabel}</span>
            )}
          </button>

          {dndMenuOpen && (
            <div className="dnd-popover-menu" role="menu">
              <div className="dnd-popover-header">おやすみモード（通知停止）</div>
              <button
                type="button"
                className="column-context-item"
                role="menuitem"
                onClick={() => {
                  onSetDnd('30m');
                  setDndMenuOpen(false);
                }}
              >
                <span>30 分間おやすみ</span>
              </button>
              <button
                type="button"
                className="column-context-item"
                role="menuitem"
                onClick={() => {
                  onSetDnd('60m');
                  setDndMenuOpen(false);
                }}
              >
                <span>1 時間おやすみ</span>
              </button>
              <button
                type="button"
                className="column-context-item"
                role="menuitem"
                onClick={() => {
                  onSetDnd('manual');
                  setDndMenuOpen(false);
                }}
              >
                <span>手動解除までおやすみ</span>
              </button>
              {dndActive && (
                <>
                  <div className="column-context-divider" />
                  <button
                    type="button"
                    className="column-context-item"
                    role="menuitem"
                    onClick={() => {
                      onSetDnd('off');
                      setDndMenuOpen(false);
                    }}
                  >
                    <span>おやすみモードを解除</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          className="icon-btn icon-btn-with-badge"
          data-active={isNotificationHistoryOpen}
          onClick={onOpenNotificationHistory}
          title={
            notificationHistoryUnreadCount > 0
              ? `通知履歴（未読 ${notificationHistoryUnreadCount} 件）`
              : '通知履歴（統合インボックス）'
          }
          aria-label="通知履歴を開く"
        >
          <Bell
            key={`bell-${bellRingTickRef.current}`}
            size={14}
            strokeWidth={1.75}
            className={bellRingTickRef.current > 0 ? 'topbar-bell-ring' : undefined}
          />
          {notificationHistoryUnreadCount > 0 && (
            <span className="icon-btn-badge" aria-hidden="true">
              {notificationHistoryUnreadCount > 99
                ? '99+'
                : notificationHistoryUnreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          title="アプリ設定（自動起動・ミュートワード・JSONバックアップ）"
          aria-label="アプリ設定"
        >
          <Settings size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenShortcutsHelp}
          title="キーボードショートカット一覧 (Ctrl+/)"
          aria-label="キーボードショートカット一覧"
        >
          <Keyboard size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="icon-btn"
          data-active={alwaysOnTop}
          onClick={onToggleAlwaysOnTop}
          title={alwaysOnTop ? '最前面固定を解除' : '常に最前面に表示'}
          aria-label={alwaysOnTop ? '最前面固定を解除' : '常に最前面に表示'}
        >
          {alwaysOnTop ? (
            <PinOff size={14} strokeWidth={1.8} />
          ) : (
            <Pin size={14} strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={`テーマ: ${THEME_META[theme].label}（クリックで切替）`}
          aria-label="テーマ切替"
        >
          {theme === 'system' ? (
            <Monitor size={15} strokeWidth={1.75} />
          ) : THEME_META[theme].isDark ? (
            <Moon size={15} strokeWidth={1.75} />
          ) : (
            <Sun size={15} strokeWidth={1.75} />
          )}
        </button>
      </div>

      {hoveredAccountCard && (
        <AccountHoverPopover
          account={hoveredAccountCard.account}
          unread={hoveredAccountCard.unread}
          statusLabel={
            hoveredAccountCard.isVisible
              ? 'クリックで非表示'
              : '非表示中・クリックで表示'
          }
          x={hoveredAccountCard.x}
          y={hoveredAccountCard.y}
        />
      )}
    </header>
  );
}
