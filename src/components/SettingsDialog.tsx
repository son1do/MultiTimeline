import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, RefreshCw, Upload, X } from 'lucide-react';
import type {
  AppUpdateInfo,
  NotificationPreferences,
  ThemeMode,
} from '../../shared/types';
import { THEME_META } from '../../shared/types';

const THEME_OPTIONS: ThemeMode[] = ['dark', 'slate', 'light', 'paper', 'system'];

interface SettingsDialogProps {
  open: boolean;
  theme: ThemeMode;
  minimizeToTray: boolean;
  unifyBackgroundTheme: boolean;
  quietColumnHeaders: boolean;
  mutedKeywords: string[];
  notificationPreferences: NotificationPreferences;
  onClose: () => void;
  onSelectTheme: (theme: ThemeMode) => void;
  onToggleMinimizeToTray: () => void;
  onToggleUnifyBackgroundTheme: () => void;
  onToggleQuietColumnHeaders: () => void;
  onUpdateMutedKeywords: (keywords: string[]) => void;
  onUpdateNotificationPreferences: (next: NotificationPreferences) => void;
  onExportWorkspace: () => Promise<boolean>;
  onImportWorkspace: () => Promise<boolean>;
  updateInfo: AppUpdateInfo | null;
  checkingUpdate: boolean;
  onCheckUpdate: () => Promise<void>;
  onOpenUpdateRelease: (url: string) => void;
}

export function SettingsDialog({
  open,
  theme,
  minimizeToTray,
  unifyBackgroundTheme,
  quietColumnHeaders,
  mutedKeywords,
  notificationPreferences,
  onClose,
  onSelectTheme,
  onToggleMinimizeToTray,
  onToggleUnifyBackgroundTheme,
  onToggleQuietColumnHeaders,
  onUpdateMutedKeywords,
  onUpdateNotificationPreferences,
  onExportWorkspace,
  onImportWorkspace,
  updateInfo,
  checkingUpdate,
  onCheckUpdate,
  onOpenUpdateRelease,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [keywordsText, setKeywordsText] = useState('');
  const [autoStart, setAutoStart] = useState(false);
  const [autoStartLoaded, setAutoStartLoaded] = useState(false);
  const [confirmingImport, setConfirmingImport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      setKeywordsText(mutedKeywords.join('\n'));
      setConfirmingImport(false);
      setStatusMessage(null);
      if (window.desktop) {
        void window.desktop
          .getAutoStart()
          .then((enabled) => {
            setAutoStart(enabled);
            setAutoStartLoaded(true);
          })
          .catch(() => {
            setAutoStartLoaded(true);
          });
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, mutedKeywords]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  const parseKeywords = (raw: string): string[] =>
    Array.from(
      new Set(
        raw
          .split(/[\r\n,、]+/)
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      )
    );

  const parsedDraftKeywords = parseKeywords(keywordsText);
  const isKeywordsDirty =
    parsedDraftKeywords.length !== mutedKeywords.length ||
    parsedDraftKeywords.some((kw, idx) => kw !== mutedKeywords[idx]);

  const handleSaveKeywords = (silent = false) => {
    onUpdateMutedKeywords(parsedDraftKeywords);
    if (!silent) {
      setStatusMessage(`ミュートワードを保存しました（${parsedDraftKeywords.length} 件）`);
    }
  };

  const handleToggleAutoStart = async () => {
    if (!window.desktop) {
      return;
    }
    const next = !autoStart;
    try {
      const applied = await window.desktop.setAutoStart(next);
      setAutoStart(applied);
      setStatusMessage(
        applied ? 'Windows 自動起動を有効にしました' : 'Windows 自動起動を無効にしました'
      );
    } catch {
      setStatusMessage('自動起動設定の更新に失敗しました');
    }
  };

  const handleExport = async () => {
    try {
      const ok = await onExportWorkspace();
      if (ok) {
        setStatusMessage('設定を JSON ファイルへエクスポートしました');
      }
    } catch {
      setStatusMessage('エクスポートに失敗しました');
    }
  };

  const handleImport = async () => {
    setConfirmingImport(false);
    try {
      const ok = await onImportWorkspace();
      if (ok) {
        setStatusMessage(
          '設定をインポートしました（旧設定は workspace.backup.json へ退避済み）'
        );
      }
    } catch {
      setStatusMessage('インポートに失敗しました（JSON 形式を確認してください）');
    }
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
      <div className="modal-header">
        <h2 className="modal-title">アプリ設定</h2>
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
        <section className="pref-section">
          <span className="pref-section-title">常駐・外観</span>
          <div className="pref-card">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={minimizeToTray}
                onChange={onToggleMinimizeToTray}
              />
              <span>閉じるボタン（×）で終了せずシステムトレイに常駐する</span>
            </label>

            {window.desktop && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={autoStart}
                  disabled={!autoStartLoaded}
                  onChange={() => void handleToggleAutoStart()}
                />
                <span>Windows サインイン時に自動起動する</span>
              </label>
            )}

            <hr className="pref-card-divider" />

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={unifyBackgroundTheme}
                onChange={onToggleUnifyBackgroundTheme}
              />
              <span>X・Bluesky 等のタイムライン背景色と境界線をアプリと統一する</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={quietColumnHeaders}
                onChange={onToggleQuietColumnHeaders}
              />
              <span>静音ヘッダー（ホバー時のみカラム操作ボタンを表示）</span>
            </label>
          </div>
        </section>

        <section className="pref-section">
          <span className="pref-section-title">テーマパレット</span>
          <div className="pref-card">
            <div className="theme-picker-grid" role="radiogroup" aria-label="テーマパレット">
              {THEME_OPTIONS.map((mode) => {
                const meta = THEME_META[mode];
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={theme === mode}
                    className="theme-swatch-card"
                    data-selected={theme === mode}
                    onClick={() => onSelectTheme(mode)}
                  >
                    <span
                      className="theme-swatch-preview"
                      style={{ borderColor: meta.previewBorder }}
                    >
                      <span
                        className="theme-swatch-band"
                        style={{ backgroundColor: meta.previewBg }}
                      />
                      <span
                        className="theme-swatch-band"
                        style={{ backgroundColor: meta.previewSurface }}
                      />
                      <span
                        className="theme-swatch-accent"
                        style={{ backgroundColor: meta.previewAccent }}
                      />
                    </span>
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="pref-section">
          <span className="pref-section-title">デスクトップ通知の出し分け</span>
          <div className="pref-card">
            <span className="field-hint">
              種別フィルタは「通知」カラムを開いているアカウントに適用されます。
            </span>
            <div className="notification-category-grid">
              {(
                [
                  ['reply', '返信・メンション・引用'],
                  ['like', 'いいね'],
                  ['repost', 'リポスト・ブースト'],
                  ['follow', 'フォロー'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={notificationPreferences.categories[key]}
                    onChange={(e) =>
                      onUpdateNotificationPreferences({
                        ...notificationPreferences,
                        categories: {
                          ...notificationPreferences.categories,
                          [key]: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <hr className="pref-card-divider" />

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={notificationPreferences.silentNotifications}
                onChange={(e) =>
                  onUpdateNotificationPreferences({
                    ...notificationPreferences,
                    silentNotifications: e.target.checked,
                  })
                }
              />
              <span>通常通知をサイレント（無音ポップアップ）にする</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={notificationPreferences.silentDm}
                onChange={(e) =>
                  onUpdateNotificationPreferences({
                    ...notificationPreferences,
                    silentDm: e.target.checked,
                  })
                }
              />
              <span>DM / チャット通知をサイレント（無音ポップアップ）にする</span>
            </label>
          </div>
        </section>

        <section className="pref-section">
          <label className="pref-section-title" htmlFor="settings-mute-words">
            ミュートワード（クリーン表示 ON のカラムに適用）
          </label>
          <div className="pref-card">
            <textarea
              id="settings-mute-words"
              className="textarea-input"
              rows={4}
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              onBlur={() => {
                if (isKeywordsDirty) {
                  handleSaveKeywords(true);
                }
              }}
              placeholder="1 行に 1 キーワード（またはカンマ区切り）で入力"
            />
            <div className="settings-inline-footer">
              <span className="field-hint">
                クリーン表示 ON のカラムではプロモーション投稿も自動で非表示になります。
              </span>
              <button
                type="button"
                className={isKeywordsDirty ? 'btn btn-primary' : 'btn'}
                onClick={() => handleSaveKeywords(false)}
              >
                {isKeywordsDirty ? 'ワードを保存*' : 'ワードを保存'}
              </button>
            </div>
          </div>
        </section>

        <section className="pref-section">
          <span className="pref-section-title">バックアップ / 移行（JSON）</span>
          <div className="pref-card">
            <span className="field-hint">
              アカウント枠・プリセット・カラム構成を JSON で書き出し／読み込みします（ログイン Cookie は含まれません）。
            </span>
            <div className="settings-backup-actions">
              <button type="button" className="btn" onClick={() => void handleExport()}>
                <Download size={13} strokeWidth={1.75} />
                <span>設定をエクスポート</span>
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setConfirmingImport(true)}
              >
                <Upload size={13} strokeWidth={1.75} />
                <span>設定をインポート</span>
              </button>
            </div>

            {confirmingImport && (
              <div className="settings-confirm-bar">
                <span className="field-hint">
                  現在の設定を上書きします（直前の設定は workspace.backup.json に自動退避されます）。
                </span>
                <div className="settings-backup-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleImport()}
                  >
                    ファイルを選択して上書き
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setConfirmingImport(false)}
                  >
                    キャンセル
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="pref-section">
          <span className="pref-section-title">バージョン・アップデート</span>
          <div className="pref-card">
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">
                  {updateInfo?.hasUpdate
                    ? `新バージョン v${updateInfo.latestVersion} が利用可能`
                    : updateInfo && !updateInfo.error
                      ? `最新バージョンです（v${updateInfo.currentVersion}）`
                      : `現在バージョン${updateInfo ? ` v${updateInfo.currentVersion}` : ''}`}
                </span>
                <span className="field-hint">
                  {updateInfo?.error
                    ? `確認できませんでした: ${updateInfo.error}`
                    : 'GitHub Releases の最新タグを確認します。'}
                </span>
              </div>
              <div className="settings-backup-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={checkingUpdate}
                  onClick={() => void onCheckUpdate()}
                >
                  <RefreshCw size={12} strokeWidth={1.8} />
                  <span>{checkingUpdate ? '確認中…' : '更新を確認'}</span>
                </button>
                {updateInfo?.hasUpdate && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onOpenUpdateRelease(updateInfo.releaseUrl)}
                  >
                    <ExternalLink size={12} strokeWidth={1.8} />
                    <span>取得ページ</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {statusMessage && <div className="settings-status">{statusMessage}</div>}
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
