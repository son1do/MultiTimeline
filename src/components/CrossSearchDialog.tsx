import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { AccountProfile, ServiceKind } from '../../shared/types';
import { ACCENT_COLORS, getAccountService, SERVICE_META } from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';
import { ModalDialog } from './ModalDialog';

interface CrossSearchDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  onClose: () => void;
  onSubmit: (payload: { query: string; accountIds: string[] }) => void;
}

function getDefaultCrossSearchAccountIds(accounts: AccountProfile[]): string[] {
  const seenServices = new Set<ServiceKind>();
  const picked: string[] = [];
  for (const account of accounts) {
    const svc = getAccountService(account);
    if (!seenServices.has(svc)) {
      seenServices.add(svc);
      picked.push(account.id);
    }
  }
  return picked;
}

export function CrossSearchDialog({
  open,
  accounts,
  onClose,
  onSubmit,
}: CrossSearchDialogProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevOpenRef = useRef(false);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) {
      return;
    }
    if (justOpened) {
      setQuery('');
      setSelectedIds(getDefaultCrossSearchAccountIds(accounts));
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return;
    }
    const validIds = new Set(accounts.map((a) => a.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [open, accounts]);

  const toggleAccount = (accountId: string) => {
    setSelectedIds((prev) =>
      prev.includes(accountId)
        ? prev.filter((id) => id !== accountId)
        : [...prev, accountId]
    );
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || selectedIds.length === 0) {
      return;
    }
    onSubmit({ query: trimmed, accountIds: selectedIds });
    onClose();
  };

  return (
    <ModalDialog open={open} title="クロスサービス一括検索" onClose={onClose}>
      <form onSubmit={handleFormSubmit}>
        <div className="modal-body">
          <div className="field-group">
            <label className="field-label" htmlFor="cross-search-query">
              検索キーワード
            </label>
            <input
              ref={inputRef}
              id="cross-search-query"
              type="text"
              className="text-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="キーワード・ハッシュタグを入力（Enter で一括展開）"
              required
            />
          </div>

          <div className="field-group">
            <div className="column-settings-row">
              <span className="field-label">
                検索カラムを開くアカウント（{selectedIds.length} 件選択）
              </span>
              <div className="column-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: '22px', padding: '0 6px', fontSize: '11px' }}
                  onClick={() =>
                    setSelectedIds(getDefaultCrossSearchAccountIds(accounts))
                  }
                >
                  各サービス先頭
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: '22px', padding: '0 6px', fontSize: '11px' }}
                  onClick={() => setSelectedIds(accounts.map((a) => a.id))}
                >
                  すべて
                </button>
              </div>
            </div>

            <div className="account-list">
              {accounts.map((account) => {
                const svc = getAccountService(account);
                const checked = selectedIds.includes(account.id);
                return (
                  <label
                    key={account.id}
                    className="multi-select-row"
                    data-selected={checked}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAccount(account.id)}
                    />
                    <span
                      className="color-dot"
                      style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                    />
                    <span
                      className="service-badge"
                      data-service={svc}
                      title={SERVICE_META[svc].label}
                      aria-label={SERVICE_META[svc].label}
                    >
                      <ServiceGlyph service={svc} size={11} />
                    </span>
                    <span className="account-row-name">
                      {account.name}
                      {account.handle ? ` (@${account.handle})` : ''}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!query.trim() || selectedIds.length === 0}
          >
            <Search size={13} strokeWidth={2} />
            <span>{selectedIds.length} カラムで一括検索</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
