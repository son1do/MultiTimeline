import {
  ArrowUpToLine,
  Layers,
  Moon,
  Plus,
  RefreshCw,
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
  filterAccountId: string | null;
  theme: ThemeMode;
  onSelectPreset: (presetId: string) => void;
  onOpenPresetManager: () => void;
  onSelectFilterAccount: (accountId: string | null) => void;
  onJumpToAccountUnread: (accountId: string) => void;
  onReloadAll: () => void;
  onScrollAllTop: () => void;
  onOpenAddColumn: () => void;
  onOpenAccountManager: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  presets,
  activePresetId,
  accounts,
  unreadByAccount,
  columnCount,
  visibleColumnCount,
  filterAccountId,
  theme,
  onSelectPreset,
  onOpenPresetManager,
  onSelectFilterAccount,
  onJumpToAccountUnread,
  onReloadAll,
  onScrollAllTop,
  onOpenAddColumn,
  onOpenAccountManager,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <span className="brand-title">MultiTimeline</span>
          <span className="brand-meta">
            {accounts.length} acct / {visibleColumnCount === columnCount ? columnCount : `${visibleColumnCount}/${columnCount}`} col
          </span>
        </div>

        <div className="preset-strip" role="tablist" aria-label="ワークスペースプリセット">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={preset.id === activePresetId}
              className="preset-tab"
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

        <nav className="account-strip" aria-label="アカウント絞り込み">
          <button
            type="button"
            className="account-pill"
            data-active={filterAccountId === null}
            onClick={() => onSelectFilterAccount(null)}
          >
            すべて
          </button>
          {accounts.map((account) => {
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
                data-active={filterAccountId === account.id}
              >
                <button
                  type="button"
                  className="account-pill"
                  data-active={filterAccountId === account.id}
                  onClick={() =>
                    onSelectFilterAccount(
                      filterAccountId === account.id ? null : account.id
                    )
                  }
                  title={`${accountTitle} で絞り込み`}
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
