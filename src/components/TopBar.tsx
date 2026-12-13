import { useEffect, useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Columns3,
  Keyboard,
  Layers,
  Moon,
  PenSquare,
  Plus,
  RefreshCw,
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
import { ACCENT_COLORS } from '../../shared/types';

interface TopBarProps {
  presets: WorkspacePreset[];
  activePresetId: string;
  accounts: AccountProfile[];
  unreadByAccount: Record<string, UnreadCounts>;
  columnCount: number;
  visibleColumnCount: number;
  hiddenAccountIds: string[];
  theme: ThemeMode;
  minimizeToTray: boolean;
  onSelectPreset: (presetId: string) => void;
  onOpenPresetManager: () => void;
  onToggleAccountVisibility: (accountId: string) => void;
  onShowAllAccounts: () => void;
  onJumpToAccountUnread: (accountId: string) => void;
  onReloadAll: () => void;
  onScrollAllTop: () => void;
  onEqualizeColumnWidths: () => void;
  onOpenQuickPost: () => void;
  onOpenAddColumn: () => void;
  onOpenAccountManager: () => void;
  onOpenSettings: () => void;
  onOpenShortcutsHelp: () => void;
  onToggleMinimizeToTray: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  presets,
  activePresetId,
  accounts,
  unreadByAccount,
  columnCount,
  visibleColumnCount,
  hiddenAccountIds,
  theme,
  minimizeToTray,
  onSelectPreset,
  onOpenPresetManager,
  onToggleAccountVisibility,
  onShowAllAccounts,
  onJumpToAccountUnread,
  onReloadAll,
  onScrollAllTop,
  onEqualizeColumnWidths,
  onOpenQuickPost,
  onOpenAddColumn,
  onOpenAccountManager,
  onOpenSettings,
  onOpenShortcutsHelp,
  onToggleMinimizeToTray,
  onToggleTheme,
}: TopBarProps) {
  const presetStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const strip = presetStripRef.current;
    if (!strip || !activePresetId) {
      return;
    }
    const activeTab = strip.querySelector(`[data-preset-id="${activePresetId}"]`);
    activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [activePresetId]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <span className="brand-title">MultiTimeline</span>
          <span className="brand-meta">
            {accounts.length} acct / {visibleColumnCount === columnCount ? columnCount : `${visibleColumnCount}/${columnCount}`} col
          </span>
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

        <nav className="account-strip" aria-label="アカウント表示切替">
          <button
            type="button"
            className="account-pill"
            data-active={hiddenAccountIds.length === 0}
            onClick={onShowAllAccounts}
            title="全アカウントを表示"
          >
            <span>すべて</span>
            {hiddenAccountIds.length > 0 && (
              <span className="all-hidden-count">({hiddenAccountIds.length}非表示)</span>
            )}
          </button>
          {accounts.map((account) => {
            const isVisible = !hiddenAccountIds.includes(account.id);
            const unread = unreadByAccount[account.id] ?? { notifications: 0, dm: 0 };
            const totalUnread = unread.notifications + unread.dm;
            const accountTitle = account.handle
              ? `${account.name} (@${account.handle})`
              : account.name;
            const unreadDetailParts: string[] = [];
            if (unread.notifications > 0) {
              unreadDetailParts.push(`通知 ${unread.notifications}件`);
            }
            if (unread.dm > 0) {
              unreadDetailParts.push(`DM ${unread.dm}件`);
            }
            const unreadTooltip = `${account.name}: ${unreadDetailParts.join(' / ')} — クリックで該当カラムへ移動`;

            return (
              <div
                key={account.id}
                className="account-chip-group"
                data-active={isVisible}
                data-hidden-account={!isVisible}
              >
                <button
                  type="button"
                  className="account-pill"
                  data-active={isVisible}
                  aria-pressed={isVisible}
                  onClick={() => onToggleAccountVisibility(account.id)}
                  title={isVisible ? `${accountTitle} を非表示にする` : `${accountTitle} を表示する`}
                >
                  <span
                    className="color-dot"
                    style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                  />
                  <span>{account.name}</span>
                </button>
                {totalUnread > 0 && (
                  <button
                    type="button"
                    className="account-unread-badge"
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
          className="btn"
          onClick={onOpenQuickPost}
          disabled={accounts.length === 0}
          title="送信元アカウントを選んで新規ポストを開く (Ctrl+Shift+P)"
        >
          <PenSquare size={13} strokeWidth={1.75} />
          <span>投稿</span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onOpenAccountManager}
        >
          <Users size={14} strokeWidth={1.75} />
          <span>アカウント</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenAddColumn}
          disabled={accounts.length === 0}
        >
          <Plus size={14} strokeWidth={2} />
          <span>カラム追加</span>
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
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替'}
          aria-label={theme === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替'}
        >
          {theme === 'dark' ? (
            <Sun size={15} strokeWidth={1.75} />
          ) : (
            <Moon size={15} strokeWidth={1.75} />
          )}
        </button>
      </div>
    </header>
  );
}
