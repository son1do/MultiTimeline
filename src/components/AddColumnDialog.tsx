import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AccountProfile,
  ColumnViewKind,
} from '../../shared/types';
import {
  getAccountService,
  getServiceViewPresets,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';

interface AddColumnDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  defaultAccountId: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => void;
}

export function AddColumnDialog({
  open,
  accounts,
  defaultAccountId,
  onClose,
  onSubmit,
}: AddColumnDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [accountId, setAccountId] = useState<string>('');
  const [viewKind, setViewKind] = useState<ColumnViewKind>('home');
  const [customUrl, setCustomUrl] = useState('https://x.com/home');
  const [width, setWidth] = useState(440);
  const [readOnly, setReadOnly] = useState(false);
  const [compactMode, setCompactMode] = useState(true);

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const selectedService = getAccountService(selectedAccount);
  const servicePresets = getServiceViewPresets(
    selectedService,
    selectedAccount?.instanceUrl
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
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
      setWidth(440);
      setCompactMode(true);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, accounts, defaultAccountId]);

  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    const matched = accounts.find((a) => a.id === nextAccountId);
    if (matched) {
      setReadOnly(matched.defaultReadOnly);
      const nextService = getAccountService(matched);
      if (viewKind !== 'custom') {
        setCustomUrl(
          getServiceViewPresets(nextService, matched.instanceUrl)[viewKind].defaultUrl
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

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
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
      width,
      readOnly,
      compactMode,
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <form onSubmit={handleFormSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">カラムを追加</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="閉じる"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <label className="field-label" htmlFor="add-col-account">
              アカウント
            </label>
            <select
              id="add-col-account"
              className="select-input"
              value={accountId}
              onChange={(e) => handleAccountChange(e.target.value)}
            >
              {accounts.map((account) => {
                const svc = getAccountService(account);
                return (
                  <option key={account.id} value={account.id}>
                    [{SERVICE_META[svc].label}] {account.name}
                    {account.handle ? ` (@${account.handle})` : ''}
                  </option>
                );
              })}
            </select>
          </div>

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
                placeholder={`${normalizeInstanceOrigin(selectedService, selectedAccount?.instanceUrl)}/...`}
                required
              />
              <span className="field-hint">
                リストURL、検索URL、特定ユーザープロフィールなどを指定できます。
              </span>
            </div>
          )}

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
    </dialog>
  );
}
