import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Copy,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ReadLaterItem, ServiceKind } from '../../shared/types';
import { SERVICE_META } from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

type ServiceFilterValue = 'all' | 'web' | ServiceKind;

interface ReadLaterDrawerProps {
  open: boolean;
  items: ReadLaterItem[];
  onClose: () => void;
  onAddManual: (url: string, note: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onRemoveItem: (id: string) => void;
  onOpenInColumn: (item: ReadLaterItem) => void;
  onOpenExternal: (url: string) => void;
  onCopyUrl: (url: string) => void;
}

export function ReadLaterDrawer({
  open,
  items,
  onClose,
  onAddManual,
  onUpdateNote,
  onRemoveItem,
  onOpenInColumn,
  onOpenExternal,
  onCopyUrl,
}: ReadLaterDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilterValue>('all');
  const [manualUrl, setManualUrl] = useState('');
  const [manualNote, setManualNote] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (searchQuery) {
          setSearchQuery('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, searchQuery]);

  const availableFilters = useMemo<Array<{ value: ServiceFilterValue; label: string }>>(() => {
    const seen = new Set<ServiceFilterValue>();
    let hasWeb = false;
    for (const item of items) {
      if (item.service) {
        seen.add(item.service);
      } else {
        hasWeb = true;
      }
    }
    const tabs: Array<{ value: ServiceFilterValue; label: string }> = [
      { value: 'all', label: 'すべて' },
    ];
    for (const svc of seen) {
      if (svc !== 'all' && svc !== 'web') {
        tabs.push({ value: svc, label: SERVICE_META[svc].shortLabel });
      }
    }
    if (hasWeb) {
      tabs.push({ value: 'web', label: 'WEB' });
    }
    return tabs;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (serviceFilter === 'web' && item.service !== null) {
        return false;
      }
      if (serviceFilter !== 'all' && serviceFilter !== 'web' && item.service !== serviceFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return `${item.title} ${item.snippet ?? ''} ${item.note ?? ''} ${item.url}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, searchQuery, serviceFilter]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="drawer-backdrop"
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
        aria-label="あとで読むクリッピング"
      >
        <div className="notif-drawer-header">
          <div className="notif-drawer-title-group">
            <Bookmark size={14} strokeWidth={1.85} />
            <h2 className="notif-drawer-title">あとで読む</h2>
            {items.length > 0 && (
              <span className="notif-drawer-unread-pill">{items.length}</span>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title="閉じる (Esc)"
            aria-label="あとで読むを閉じる"
          >
            <X size={14} strokeWidth={1.85} />
          </button>
        </div>

        <form
          className="read-later-add-form"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = manualUrl.trim();
            if (!trimmed) {
              return;
            }
            onAddManual(trimmed, manualNote.trim());
            setManualUrl('');
            setManualNote('');
          }}
        >
          <input
            type="url"
            className="notif-drawer-search-input"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="URL を手動で追加（https://...）"
            aria-label="あとで読む URL を追加"
          />
          <div className="read-later-add-row">
            <input
              type="text"
              className="notif-drawer-search-input"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="メモ（任意）"
              aria-label="あとで読むメモ"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!manualUrl.trim()}
            >
              <Plus size={12} strokeWidth={2} />
              <span>保存</span>
            </button>
          </div>
        </form>

        <div className="notif-drawer-search">
          <Search size={12} strokeWidth={1.85} className="notif-drawer-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            className="notif-drawer-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="タイトル・メモ・URL で絞り込み…"
            aria-label="あとで読むを絞り込み"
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

        {availableFilters.length > 2 && (
          <div className="read-later-filter-bar" role="tablist" aria-label="サービスで絞り込み">
            {availableFilters.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={serviceFilter === tab.value}
                className="notif-filter-tab"
                data-active={serviceFilter === tab.value}
                onClick={() => setServiceFilter(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div className="notif-drawer-list">
          {filteredItems.length === 0 ? (
            <div className="notif-drawer-empty">
              <Bookmark size={26} strokeWidth={1.5} />
              <p>
                {items.length === 0
                  ? '保存されたクリップはまだありません'
                  : '条件に一致するクリップがありません'}
              </p>
              <span>
                タイムライン上のポストやリンクを右クリック →「あとで読むに保存」でここへ追加できます。
              </span>
            </div>
          ) : (
            filteredItems.map((item) => (
              <div key={item.id} className="read-later-item">
                <div className="read-later-item-head">
                  <span className="read-later-service-tag">
                    {item.service ? (
                      <>
                        <ServiceGlyph service={item.service} size={11} />
                        <span>{SERVICE_META[item.service].shortLabel}</span>
                      </>
                    ) : (
                      <span>WEB</span>
                    )}
                  </span>
                  <span className="read-later-time">
                    {new Date(item.savedAt).toLocaleDateString('ja-JP', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  className="read-later-title-btn"
                  onClick={() => onOpenInColumn(item)}
                  title="対応アカウントのカラムで開く"
                >
                  {item.title}
                </button>
                {item.snippet && item.snippet !== item.title && (
                  <p className="read-later-snippet">{item.snippet}</p>
                )}
                <input
                  type="text"
                  className="read-later-note-input"
                  value={item.note ?? ''}
                  onChange={(e) => onUpdateNote(item.id, e.target.value)}
                  placeholder="メモを追加…"
                  aria-label="クリップのメモ"
                />
                <div className="read-later-item-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onOpenExternal(item.url)}
                    title="外部ブラウザで開く"
                  >
                    <ExternalLink size={11} strokeWidth={1.8} />
                    <span>外部</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onCopyUrl(item.url)}
                    title="URL をコピー"
                  >
                    <Copy size={11} strokeWidth={1.8} />
                    <span>コピー</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => onRemoveItem(item.id)}
                    title="削除"
                    aria-label="クリップを削除"
                  >
                    <Trash2 size={11} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
