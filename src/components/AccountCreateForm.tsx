import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AccentColorId, ServiceKind } from '../../shared/types';
import { ACCENT_COLORS, SERVICE_META, SERVICE_ORDER } from '../../shared/types';

const COLOR_KEYS: AccentColorId[] = [
  'cobalt',
  'amber',
  'sage',
  'coral',
  'slate',
  'plum',
];

interface AccountCreateFormProps {
  resetKey: string;
  defaultColorIndex: number;
  onAddAccount: (payload: {
    name: string;
    handle: string;
    service: ServiceKind;
    instanceUrl?: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    notificationsEnabled: boolean;
    dmNotificationsEnabled: boolean;
    openHomeColumn: boolean;
  }) => void;
}

export function AccountCreateForm({
  resetKey,
  defaultColorIndex,
  onAddAccount,
}: AccountCreateFormProps) {
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [service, setService] = useState<ServiceKind>('x');
  const [instanceUrl, setInstanceUrl] = useState('');
  const [color, setColor] = useState<AccentColorId>('cobalt');
  const [defaultReadOnly, setDefaultReadOnly] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dmNotificationsEnabled, setDmNotificationsEnabled] = useState(true);
  const [openHomeColumn, setOpenHomeColumn] = useState(true);

  useEffect(() => {
    setColor(COLOR_KEYS[defaultColorIndex % COLOR_KEYS.length]);
    setName('');
    setHandle('');
    setService('x');
    setInstanceUrl('');
    setDefaultReadOnly(false);
    setNotificationsEnabled(true);
    setDmNotificationsEnabled(true);
    setOpenHomeColumn(true);
  }, [resetKey, defaultColorIndex]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      return;
    }
    onAddAccount({
      name: name.trim(),
      handle: handle.trim().replace(/^@/, ''),
      service,
      instanceUrl: SERVICE_META[service].supportsCustomInstance
        ? instanceUrl.trim() || SERVICE_META[service].origin
        : undefined,
      color,
      defaultReadOnly,
      notificationsEnabled,
      dmNotificationsEnabled,
      openHomeColumn,
    });
    setName('');
    setHandle('');
    setInstanceUrl('');
  };

  return (
    <section className="pref-section">
      <span className="pref-section-title">新しいアカウント枠を追加</span>
      <form onSubmit={handleSubmit} className="pref-card">
        <div className="field-group">
          <span className="field-label">サービス</span>
          <div className="service-selector" role="radiogroup" aria-label="サービス選択">
            {SERVICE_ORDER.map((svc) => (
              <button
                key={svc}
                type="button"
                role="radio"
                aria-checked={service === svc}
                className="service-option-btn"
                data-selected={service === svc}
                onClick={() => {
                  setService(svc);
                  setInstanceUrl(
                    SERVICE_META[svc].supportsCustomInstance
                      ? SERVICE_META[svc].origin
                      : ''
                  );
                }}
              >
                {SERVICE_META[svc].label}
              </button>
            ))}
          </div>
        </div>

        {SERVICE_META[service].supportsCustomInstance && (
          <div className="field-group">
            <label className="field-label" htmlFor="acct-instance">
              サーバー URL（インスタンス）
            </label>
            <input
              id="acct-instance"
              type="text"
              className="text-input"
              value={instanceUrl}
              onChange={(e) => setInstanceUrl(e.target.value)}
              placeholder={SERVICE_META[service].origin}
            />
            <span className="field-hint">
              利用している {SERVICE_META[service].label} サーバーの URL（例:{' '}
              {SERVICE_META[service].origin}）
            </span>
          </div>
        )}

        <div className="field-group">
          <label className="field-label" htmlFor="acct-name">
            表示名（ラベル）
          </label>
          <input
            id="acct-name"
            type="text"
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例: 仕事用 / ニュース収集 / 趣味垢"
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="acct-handle">
            メモ用ハンドル（任意）
          </label>
          <input
            id="acct-handle"
            type="text"
            className="text-input"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="username（@不要）"
          />
        </div>

        <div className="field-group">
          <span className="field-label">識別カラー</span>
          <div className="color-swatch-row">
            {COLOR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className="color-swatch-btn"
                data-selected={color === key}
                onClick={() => setColor(key)}
                title={ACCENT_COLORS[key].label}
                aria-label={ACCENT_COLORS[key].label}
              >
                <span
                  className="color-swatch-inner"
                  style={{ backgroundColor: ACCENT_COLORS[key].hex }}
                />
              </button>
            ))}
          </div>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={defaultReadOnly}
            onChange={(e) => setDefaultReadOnly(e.target.checked)}
          />
          <span>新規カラム作成時にデフォルトで閲覧専用ロックにする</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
          />
          <span>通常通知を Windows デスクトップ通知で受け取る</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={dmNotificationsEnabled}
            onChange={(e) => setDmNotificationsEnabled(e.target.checked)}
          />
          <span>新着 DM を Windows デスクトップ通知で受け取る</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={openHomeColumn}
            onChange={(e) => setOpenHomeColumn(e.target.checked)}
          />
          <span>追加と同時にホームタイムラインのカラムを開く</span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Plus size={14} strokeWidth={2} />
            <span>アカウントを追加</span>
          </button>
        </div>
      </form>
    </section>
  );
}
