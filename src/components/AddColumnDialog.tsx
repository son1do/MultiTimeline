import { useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import type {
  AccountProfile,
  ColumnViewKind,
  UrlBookmark,
} from '../../shared/types';
import {
  ACCENT_COLORS,
  getAccountService,
  getServiceViewPresets,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';
import { ModalDialog } from './ModalDialog';
import { ServiceGlyph } from './ServiceGlyph';

interface AddColumnDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  urlBookmarks: UrlBookmark[];
  defaultAccountId: string | null;
  onClose: () => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  onSubmit: (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    rssFeedUrl?: string;
    customLabel?: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => void;
}

export function AddColumnDialog({
  open,
  accounts,
  urlBookmarks,
  defaultAccountId,
  onClose,
  onRemoveBookmark,
  onSubmit,
}: AddColumnDialogProps) {
  const prevOpenRef = useRef(false);
  const [accountId, setAccountId] = useState<string>('');
  const [viewKind, setViewKind] = useState<ColumnViewKind>('home');
  const [customUrl, setCustomUrl] = useState('https://x.com/home');
  const [isRssFeed, setIsRssFeed] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [width, setWidth] = useState(440);
  const [readOnly, setReadOnly] = useState(false);
  const [compactMode, setCompactMode] = useState(true);

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const selectedService = getAccountService(selectedAccount);
  const selectedHandleHint =
    selectedAccount?.handle?.trim() ||
    (selectedAccount?.name.trim().startsWith('@') ? selectedAccount.name.trim() : '');
  const servicePresets = getServiceViewPresets(
    selectedService,
    selectedAccount?.instanceUrl,
    selectedHandleHint
  );

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) {
      return;
    }
    if (justOpened) {
      const targetAccount =
        accounts.find((a) => a.id === defaultAccountId) ?? accounts[0];
      const targetService = getAccountService(targetAccount);
      if (targetAccount) {
        setAccountId(targetAccount.id);
        setReadOnly(targetAccount.defaultReadOnly);
      }
      setViewKind('home');
      setCustomUrl(
        getServiceViewPresets(targetService, targetAccount?.instanceUrl).home.defaultUrl
      );
      setIsRssFeed(false);
      setCustomLabel('');
      setWidth(440);
      setCompactMode(true);
      return;
    }
    if (accounts.length > 0 && !accounts.some((a) => a.id === accountId)) {
      const fallback = accounts[0];
      setAccountId(fallback.id);
      setReadOnly(fallback.defaultReadOnly);
    }
  }, [open, accounts, defaultAccountId, accountId]);

  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    const matched = accounts.find((a) => a.id === nextAccountId);
    if (matched) {
      setReadOnly(matched.defaultReadOnly);
      const nextService = getAccountService(matched);
      if (viewKind !== 'custom') {
        setCustomUrl(
          getServiceViewPresets(
          nextService,
          matched.instanceUrl,
          matched.handle?.trim() ||
            (matched.name.trim().startsWith('@') ? matched.name.trim() : '')
        )[viewKind].defaultUrl
        );
      }
    }
  };

  const handleViewKindChange = (nextKind: ColumnViewKind) => {
    setViewKind(nextKind);
    if (nextKind !== 'custom') {
      setCustomUrl(servicePresets[nextKind].defaultUrl);
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!accountId) {
      return;
    }
    onSubmit({
      accountId,
      viewKind,
      customUrl: viewKind === 'custom' ? customUrl : servicePresets[viewKind].defaultUrl,
      rssFeedUrl: viewKind === 'custom' && isRssFeed ? customUrl.trim() : undefined,
      customLabel: customLabel.trim() || undefined,
      width,
      readOnly,
      compactMode,
    });
    onClose();
  };

  return (
    <ModalDialog open={open} title="カラムを追加" onClose={onClose}>
      <form onSubmit={handleFormSubmit}>
        <div className="modal-body">
          <div className="field-group">
            <span className="field-label">アカウント</span>
            <div
              className="account-picker-list"
              role="radiogroup"
              aria-label="追加先アカウント"
            >
              {accounts.map((account) => {
                const svc = getAccountService(account);
                const selected = account.id === accountId;
                const accent = ACCENT_COLORS[account.color] ?? ACCENT_COLORS.cobalt;
                return (
                  <button
                    key={account.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className="account-picker-option"
                    data-selected={selected}
                    onClick={() => handleAccountChange(account.id)}
                  >
                    <span
                      className="color-dot"
                      style={{ backgroundColor: accent.hex }}
                    />
                    <span
                      className="service-badge"
                      data-service={svc}
                      title={SERVICE_META[svc].label}
                      aria-label={SERVICE_META[svc].label}
                    >
                      <ServiceGlyph service={svc} size={11} />
                    </span>
                    <span className="account-picker-name">{account.name}</span>
                    {account.handle && (
                      <span className="account-picker-handle">@{account.handle}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {urlBookmarks.length > 0 && (
            <div className="field-group">
              <span className="field-label dialog-bookmark-heading">
                <Star size={11} strokeWidth={2} />
                <span>お気に入り URL から選ぶ</span>
              </span>
              <div className="dialog-bookmarks-list">
                {[...urlBookmarks]
                  .sort((a, b) => {
                    const aMatch = a.service === selectedService ? 0 : 1;
                    const bMatch = b.service === selectedService ? 0 : 1;
                    if (aMatch !== bMatch) {
                      return aMatch - bMatch;
                    }
                    return b.createdAt - a.createdAt;
                  })
                  .map((bookmark) => (
                    <div key={bookmark.id} className="column-bookmark-chip">
                      <button
                        type="button"
                        className="column-bookmark-select"
                        onClick={() => {
                          if (
                            bookmark.service &&
                            bookmark.service !== selectedService
                          ) {
                            const matchingAccount = accounts.find(
                              (a) => getAccountService(a) === bookmark.service
                            );
                            if (matchingAccount) {
                              setAccountId(matchingAccount.id);
                              setReadOnly(matchingAccount.defaultReadOnly);
                            }
                          }
                          setViewKind('custom');
                          setCustomUrl(bookmark.url);
                          setCustomLabel(bookmark.label);
                        }}
                        title={`${bookmark.label}\n${bookmark.url}`}
                      >
                        {bookmark.service && (
                          <ServiceGlyph service={bookmark.service} size={10} />
                        )}
                        <span className="column-bookmark-label">{bookmark.label}</span>
                      </button>
                      <button
                        type="button"
                        className="column-bookmark-remove"
                        onClick={() => onRemoveBookmark(bookmark.id)}
                        title="お気に入りから削除"
                        aria-label={`${bookmark.label} を削除`}
                      >
                        <X size={10} strokeWidth={2} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="add-col-view">
              表示するページ
            </label>
            <select
              id="add-col-view"
              className="select-input"
              value={viewKind}
              onChange={(e) => handleViewKindChange(e.target.value as ColumnViewKind)}
            >
              {(Object.keys(servicePresets) as ColumnViewKind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {servicePresets[kind].label}
                </option>
              ))}
            </select>
          </div>

          {viewKind === 'custom' && (
            <div className="field-group">
              <label className="field-label" htmlFor="add-col-url">
                カスタムURL
              </label>
              <input
                id="add-col-url"
                type="text"
                className="text-input"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder={
                  isRssFeed
                    ? 'https://example.com/feed.xml (RSS / Atom)'
                    : `${normalizeInstanceOrigin(selectedService, selectedAccount?.instanceUrl)}/...`
                }
                required
              />
              <label className="checkbox-row" style={{ marginTop: '6px' }}>
                <input
                  type="checkbox"
                  checked={isRssFeed}
                  onChange={(e) => setIsRssFeed(e.target.checked)}
                />
                <span>RSS / Atom フィードとして超軽量ネイティブ表示する（WebView 不使用）</span>
              </label>
              <span className="field-hint">
                リストURL、検索URL、特定ユーザープロフィールなどを指定できます。
              </span>
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="add-col-label">
              カラムラベル（任意）
            </label>
            <input
              id="add-col-label"
              type="text"
              className="text-input"
              maxLength={40}
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="例: 技術リスト / r/programming"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="add-col-width">
              初期幅 <span className="mono-value">{width}px</span>
            </label>
            <input
              id="add-col-width"
              type="range"
              min={340}
              max={680}
              step={20}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
            />
            <span>閲覧専用ロックを有効にする（いいね・リポスト・投稿を無効化）</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={compactMode}
              onChange={(e) => setCompactMode(e.target.checked)}
            />
            <span>コンパクト表示を有効にする（左右サイドバーを非表示）</span>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button type="submit" className="btn btn-primary">
            カラムを追加
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
