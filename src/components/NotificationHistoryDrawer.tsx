import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Download,
  Eye,
  EyeOff,
  Mail,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccountProfile,
  NotificationCategory,
  NotificationHistoryEntry,
} from '../../shared/types';
import { ACCENT_COLORS } from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

type HistoryFilterKind = 'all' | 'notifications' | 'dm' | 'unread';

const CATEGORY_BADGE_LABELS: Record<NotificationCategory, string> = {
  reply: '返信',
  like: 'いいね',
  repost: 'リポスト',
  follow: 'フォロー',
  other: '通知',
};

function formatDateGroupLabel(timestamp: number, now: number): string {
  const diffMs = Math.max(0, now - timestamp);
  if (diffMs < 10 * 60 * 1000) {
    return 'たった今';
  }
  if (diffMs < 60 * 60 * 1000) {
    return '1時間以内';
  }
  const target = new Date(timestamp);
  const current = new Date(now);
  const startOfToday = new Date(
    current.getFullYear(),
    current.getMonth(),
    current.getDate()
  ).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return '今日';
  }
  if (diffDays === 1) {
    return '昨日';
  }
  return `${target.getMonth() + 1}月${target.getDate()}日`;
}

function formatRelativeTime(timestamp: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) {
    return 'たった今';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}分前`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}時間前`;
  }
  const date = new Date(timestamp);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${min}`;
}

interface NotificationHistoryDrawerProps {
  open: boolean;
  entries: NotificationHistoryEntry[];
  accounts: AccountProfile[];
  onClose: () => void;
  onSelectEntry: (
    entry: NotificationHistoryEntry,
    options?: { keepOpen?: boolean }
  ) => void;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
}

export function NotificationHistoryDrawer({
  open,
  entries,
  accounts,
  onClose,
  onSelectEntry,
  onMarkAllRead,
  onClearHistory,
}: NotificationHistoryDrawerProps) {
  const [filterKind, setFilterKind] = useState<HistoryFilterKind>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [hideRead, setHideRead] = useState<boolean>(false);
  const [closeOnSelect, setCloseOnSelect] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('multitimeline:notif-close-on-select') !== '0';
    } catch {
      return true;
    }
  });
  const [compactItems, setCompactItems] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('multitimeline:notif-compact') === '1';
    } catch {
      return false;
    }
  });
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [exportMenuOpen]);

  const triggerDownload = (content: string, mime: string, ext: 'csv' | 'json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const a = document.createElement('a');
    a.href = url;
    a.download = `multitimeline-notifications-${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportHistory = (format: 'csv' | 'json') => {
    setExportMenuOpen(false);
    if (entries.length === 0) {
      return;
    }
    if (format === 'json') {
      triggerDownload(
        JSON.stringify(entries, null, 2),
        'application/json;charset=utf-8',
        'json'
      );
      return;
    }
    const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const header = ['timestamp', 'service', 'account', 'kind', 'category', 'read', 'title', 'body'];
    const rows = entries.map((entry) =>
      [
        new Date(entry.timestamp).toISOString(),
        entry.service,
        entry.accountName,
        entry.kind,
        entry.category ?? '',
        entry.read ? 'true' : 'false',
        entry.title,
        entry.body,
      ]
        .map(escapeCsv)
        .join(',')
    );
    triggerDownload(
      `\uFEFF${[header.join(','), ...rows].join('\n')}`,
      'text/csv;charset=utf-8',
      'csv'
    );
  };

  useEffect(() => {
    if (
      accountFilter !== 'all' &&
      !accounts.some((account) => account.id === accountFilter)
    ) {
      setAccountFilter('all');
    }
  }, [accounts, accountFilter]);

  useEffect(() => {
    if (!open) {
      setFocusedIndex(-1);
      return;
    }
    setNowTick(Date.now());
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [open]);

  const unreadCount = useMemo(
    () => entries.reduce((sum, entry) => sum + (entry.read ? 0 : 1), 0),
    [entries]
  );

  const stats24h = useMemo(() => {
    const cutoff = nowTick - 24 * 60 * 60 * 1000;
    const counts = { dm: 0, reply: 0, like: 0, repost: 0, follow: 0 };
    for (const entry of entries) {
      if (entry.timestamp < cutoff) {
        continue;
      }
      if (entry.kind === 'dm') {
        counts.dm += 1;
      } else if (entry.category === 'reply') {
        counts.reply += 1;
      } else if (entry.category === 'like') {
        counts.like += 1;
      } else if (entry.category === 'repost') {
        counts.repost += 1;
      } else if (entry.category === 'follow') {
        counts.follow += 1;
      }
    }
    return counts;
  }, [entries, nowTick]);

  const has24hStats =
    stats24h.dm + stats24h.reply + stats24h.like + stats24h.repost + stats24h.follow > 0;

  const filteredEntries = useMemo(() => {
    const terms = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return entries.filter((entry) => {
      if (accountFilter !== 'all' && entry.accountId !== accountFilter) {
        return false;
      }
      if (filterKind === 'notifications' && entry.kind !== 'notifications') {
        return false;
      }
      if (filterKind === 'dm' && entry.kind !== 'dm') {
        return false;
      }
      if (filterKind === 'unread' && entry.read) {
        return false;
      }
      if (terms.length > 0) {
        const haystack =
          `${entry.accountName} ${entry.title} ${entry.body}`.toLowerCase();
        if (!terms.every((term) => haystack.includes(term))) {
          return false;
        }
      }
      return true;
    });
  }, [entries, accountFilter, filterKind, searchQuery]);

  const filteredUnreadCount = useMemo(
    () => filteredEntries.reduce((acc, entry) => acc + (entry.read ? 0 : 1), 0),
    [filteredEntries]
  );
  const filteredReadCount = filteredEntries.length - filteredUnreadCount;
  const visibleEntries = useMemo(
    () =>
      hideRead && filterKind !== 'unread'
        ? filteredEntries.filter((entry) => !entry.read)
        : filteredEntries,
    [filteredEntries, hideRead, filterKind]
  );

  useEffect(() => {
    if (focusedIndex >= visibleEntries.length) {
      setFocusedIndex(visibleEntries.length > 0 ? visibleEntries.length - 1 : -1);
    }
  }, [visibleEntries.length, focusedIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const inInput =
        activeEl === searchInputRef.current ||
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'SELECT' ||
        activeEl?.tagName === 'TEXTAREA';

      if (event.key === 'Escape') {
        event.preventDefault();
        if (activeEl === searchInputRef.current && searchInputRef.current?.value) {
          setSearchQuery('');
          return;
        }
        onClose();
        return;
      }

      if (event.key === 'ArrowDown' && visibleEntries.length > 0) {
        event.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev < visibleEntries.length - 1 ? prev + 1 : 0;
          window.requestAnimationFrame(() => {
            listRef.current
              ?.querySelector(`[data-notif-idx="${next}"]`)
              ?.scrollIntoView({ block: 'nearest' });
          });
          return next;
        });
        return;
      }

      if (event.key === 'ArrowUp' && visibleEntries.length > 0) {
        event.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev > 0 ? prev - 1 : visibleEntries.length - 1;
          window.requestAnimationFrame(() => {
            listRef.current
              ?.querySelector(`[data-notif-idx="${next}"]`)
              ?.scrollIntoView({ block: 'nearest' });
          });
          return next;
        });
        return;
      }

      if (event.key === 'Enter' && !inInput && focusedIndex >= 0) {
        const entry = visibleEntries[focusedIndex];
        if (entry) {
          event.preventDefault();
          onSelectEntry(entry, { keepOpen: !closeOnSelect });
        }
        return;
      }

      if (
        !inInput &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'r' &&
        unreadCount > 0
      ) {
        event.preventDefault();
        onMarkAllRead();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, visibleEntries, focusedIndex, unreadCount, onClose, onSelectEntry, onMarkAllRead]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className="notif-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="通知履歴（統合インボックス）"
      >
        <div className="notif-drawer-header">
          <div className="notif-drawer-title-group">
            <Bell size={15} strokeWidth={1.8} />
            <h2 className="notif-drawer-title">通知履歴</h2>
            {unreadCount > 0 && (
              <span className="notif-drawer-unread-pill">{unreadCount}</span>
            )}
          </div>
          <div className="notif-drawer-header-actions">
            <div className="notif-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className="icon-btn"
                data-active={exportMenuOpen}
                onClick={() => setExportMenuOpen((prev) => !prev)}
                disabled={entries.length === 0}
                title="通知履歴をエクスポート (CSV / JSON)"
                aria-label="通知履歴をエクスポート"
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
              >
                <Download size={14} strokeWidth={1.8} />
              </button>
              {exportMenuOpen && (
                <div className="notif-export-menu" role="menu">
                  <button
                    type="button"
                    className="column-context-item"
                    role="menuitem"
                    onClick={() => handleExportHistory('csv')}
                  >
                    <span>CSV で保存</span>
                  </button>
                  <button
                    type="button"
                    className="column-context-item"
                    role="menuitem"
                    onClick={() => handleExportHistory('json')}
                  >
                    <span>JSON で保存</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              title="すべて既読にする"
              aria-label="すべて既読にする"
            >
              <CheckCheck size={14} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClearHistory}
              disabled={entries.length === 0}
              title="通知履歴をすべてクリア"
              aria-label="通知履歴をすべてクリア"
            >
              <Trash2 size={14} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              title="閉じる (Esc)"
              aria-label="閉じる"
            >
              <X size={15} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {entries.length > 0 && (() => {
          const readCount = entries.length - unreadCount;
          const readPct = Math.round((readCount / entries.length) * 100);
          return (
            <div
              className="notif-drawer-progress"
              role="progressbar"
              aria-label="通知既読消化率"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={readPct}
              title={`既読 ${readCount} / ${entries.length} 件（${readPct}%）`}
            >
              <div
                className="notif-drawer-progress-fill"
                data-complete={unreadCount === 0}
                style={{ width: `${readPct}%` }}
              />
            </div>
          );
        })()}

        <div className="notif-drawer-filters">
          <div className="notif-filter-tabs" role="tablist" aria-label="通知種別フィルタ">
            {(
              [
                ['all', 'すべて'],
                ['notifications', '通知'],
                ['dm', 'DM'],
                ['unread', '未読'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filterKind === value}
                className="notif-filter-tab"
                data-active={filterKind === value}
                onClick={() => setFilterKind(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {accounts.length > 1 && (
            <select
              className="notif-account-select"
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value)}
              aria-label="アカウントで絞り込み"
            >
              <option value="all">全アカウント</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="notif-drawer-search">
          <Search size={13} strokeWidth={1.8} className="notif-drawer-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            className="notif-drawer-search-input"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="相手名やキーワードで絞り込み…"
            aria-label="通知履歴をキーワードで絞り込み"
          />
          {searchQuery && (
            <button
              type="button"
              className="notif-drawer-search-clear"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              title="検索をクリア"
              aria-label="検索をクリア"
            >
              <X size={12} strokeWidth={1.9} />
            </button>
          )}
        </div>

        <div className="notif-drawer-summary">
          <span className="notif-drawer-summary-count">
            未読 {filteredUnreadCount} 件 / 全 {filteredEntries.length} 件
          </span>
          <div className="pref-actions-inline">
            <button
              type="button"
              className="notif-collapse-read-btn"
              data-active={compactItems}
              onClick={() => {
                setCompactItems((prev) => {
                  const next = !prev;
                  try {
                    window.localStorage.setItem(
                      'multitimeline:notif-compact',
                      next ? '1' : '0'
                    );
                  } catch {
                    // Ignore storage errors
                  }
                  return next;
                });
              }}
              title="通知一覧の表示密度を切り替え（コンパクト / 詳細）"
            >
              <span>{compactItems ? 'コンパクト' : '詳細'}</span>
            </button>
            <button
              type="button"
              className="notif-collapse-read-btn"
              data-active={!closeOnSelect}
              onClick={() => {
                setCloseOnSelect((prev) => {
                  const next = !prev;
                  try {
                    window.localStorage.setItem(
                      'multitimeline:notif-close-on-select',
                      next ? '1' : '0'
                    );
                  } catch {
                    // Ignore storage errors
                  }
                  return next;
                });
              }}
              title="通知クリック後にドロワーを開いたままにするか切り替え"
            >
              <span>{closeOnSelect ? '移動時閉じる' : '開いたまま'}</span>
            </button>
            {filterKind !== 'unread' && filteredReadCount > 0 && (
              <button
                type="button"
                className="notif-collapse-read-btn"
                data-active={hideRead}
                onClick={() => setHideRead((prev) => !prev)}
              >
                {hideRead ? (
                  <>
                    <Eye size={11} strokeWidth={1.85} />
                    <span>既読を表示 ({filteredReadCount})</span>
                  </>
                ) : (
                  <>
                    <EyeOff size={11} strokeWidth={1.85} />
                    <span>既読を折りたたむ ({filteredReadCount})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {has24hStats && (
          <div className="notif-stats-bar" aria-label="過去24時間の通知集計">
            <span className="notif-stats-label">24h</span>
            {stats24h.dm > 0 && <span className="notif-stats-pill">DM {stats24h.dm}</span>}
            {stats24h.reply > 0 && <span className="notif-stats-pill">返信 {stats24h.reply}</span>}
            {stats24h.like > 0 && <span className="notif-stats-pill">いいね {stats24h.like}</span>}
            {stats24h.repost > 0 && <span className="notif-stats-pill">RP {stats24h.repost}</span>}
            {stats24h.follow > 0 && <span className="notif-stats-pill">フォロー {stats24h.follow}</span>}
          </div>
        )}

        <div ref={listRef} className="notif-drawer-list">
          {visibleEntries.length === 0 ? (
            <div className="notif-drawer-empty">
              <svg
                className="empty-state-graphic"
                width="56"
                height="56"
                viewBox="0 0 56 56"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="6"
                  y="6"
                  width="44"
                  height="44"
                  rx="13"
                  fill="currentColor"
                  fillOpacity="0.06"
                  stroke="currentColor"
                  strokeOpacity="0.18"
                />
                <path
                  d="M28 16C23.58 16 20 19.58 20 24V29.5L17.8 32.8C17.35 33.47 17.83 34.4 18.64 34.4H37.36C38.17 34.4 38.65 33.47 38.2 32.8L36 29.5V24C36 19.58 32.42 16 28 16Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M25.5 37.5C26.15 38.6 27.02 39.2 28 39.2C28.98 39.2 29.85 38.6 30.5 37.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
              <p>
                {entries.length === 0
                  ? '通知履歴はまだありません'
                  : hideRead && filteredReadCount > 0
                    ? `未読はありません（既読 ${filteredReadCount} 件を折りたたみ中）`
                    : '条件に一致する通知はありません'}
              </p>
              {hideRead && filteredReadCount > 0 ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setHideRead(false)}
                >
                  既読の通知を表示
                </button>
              ) : (
                <span>
                  新着通知や DM を検知するとここに時系列で記録され、クリックで該当カラムへ移動できます。
                </span>
              )}
            </div>
          ) : (
            visibleEntries.map((entry, idx) => {
              const accent = ACCENT_COLORS[entry.accountColor] ?? ACCENT_COLORS.cobalt;
              const badgeLabel =
                entry.kind === 'dm'
                  ? 'DM'
                  : entry.category
                    ? CATEGORY_BADGE_LABELS[entry.category]
                    : '通知';
              const dateLabel = formatDateGroupLabel(entry.timestamp, nowTick);
              const prevDateLabel =
                idx > 0
                  ? formatDateGroupLabel(visibleEntries[idx - 1].timestamp, nowTick)
                  : null;
              const showDateHeader = dateLabel !== prevDateLabel;

              return (
                <Fragment key={entry.id}>
                  {showDateHeader && (
                    <div className="notif-date-separator" role="separator">
                      <span>{dateLabel}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className="notif-history-item"
                    data-unread={!entry.read}
                    data-compact={compactItems}
                    data-kbd-focused={idx === focusedIndex}
                    data-notif-idx={idx}
                    style={{ '--notif-accent': accent.hex } as React.CSSProperties}
                    onMouseEnter={() => setFocusedIndex(idx)}
                    onClick={() =>
                      onSelectEntry(entry, { keepOpen: !closeOnSelect })
                    }
                  >
                    <div className="notif-history-item-top">
                      <div className="notif-history-account">
                        <span
                          className="notif-history-unread-dot"
                          data-visible={!entry.read}
                          aria-hidden="true"
                        />
                        <span
                          className="color-dot"
                          style={{ backgroundColor: accent.hex }}
                        />
                        <ServiceGlyph service={entry.service} size={11} />
                        <span className="notif-history-account-name">
                          {entry.accountName}
                        </span>
                        <span
                          className="notif-history-kind-tag"
                          data-kind={entry.kind}
                        >
                          {entry.kind === 'dm' && (
                            <Mail size={10} strokeWidth={1.9} />
                          )}
                          {badgeLabel}
                        </span>
                      </div>
                      <time className="notif-history-time">
                        {formatRelativeTime(entry.timestamp, nowTick)}
                      </time>
                    </div>
                    <div className="notif-history-body">{entry.body}</div>
                  </button>
                </Fragment>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
