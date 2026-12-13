import {
  ArrowUpToLine,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Users,
} from 'lucide-react';
import type { AccountProfile, ThemeMode } from '../../shared/types';
import { ACCENT_COLORS } from '../../shared/types';

interface TopBarProps {
  accounts: AccountProfile[];
  columnCount: number;
  visibleColumnCount: number;
  filterAccountId: string | null;
  theme: ThemeMode;
  onSelectFilterAccount: (accountId: string | null) => void;
  onReloadAll: () => void;
  onScrollAllTop: () => void;
  onOpenAddColumn: () => void;
  onOpenAccountManager: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  accounts,
  columnCount,
  visibleColumnCount,
  filterAccountId,
  theme,
  onSelectFilterAccount,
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

        <nav className="account-strip" aria-label="アカウント絞り込み">
          <button
            type="button"
            className="account-pill"
            data-active={filterAccountId === null}
            onClick={() => onSelectFilterAccount(null)}
          >
            すべて
          </button>
          {accounts.map((account) => (
            <button
              key={account.id}
              type="button"
              className="account-pill"
              data-active={filterAccountId === account.id}
              onClick={() =>
                onSelectFilterAccount(
                  filterAccountId === account.id ? null : account.id
                )
              }
              title={account.handle ? `${account.name} (@${account.handle})` : account.name}
            >
              <span
                className="color-dot"
                style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
              />
              <span>{account.name}</span>
            </button>
          ))}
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
