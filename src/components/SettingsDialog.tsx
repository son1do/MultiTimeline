import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Bell,
  Copy,
  Download,
  ExternalLink,
  Filter,
  HardDrive,
  History,
  Lock,
  MessageSquare,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AppMemoryMetrics,
  AppUpdateInfo,
  ColumnLoadMetric,
  DndSchedule,
  NotificationPreferences,
  NotificationSoundPreset,
  ThemeMode,
  UpdateDownloadProgress,
  WebViewFontPreset,
  WorkspaceBackupInfo,
} from '../../shared/types';
import { THEME_META } from '../../shared/types';
import { playNotificationSound } from '../lib/notificationSound';
import {
  buildSanitizedDiagnosticReport,
  getDiagnosticEvents,
} from '../lib/diagnosticsLog';
import { ModalDialog } from './ModalDialog';

const THEME_OPTIONS: ThemeMode[] = ['dark', 'slate', 'light', 'paper', 'system'];

type SettingsTabId =
  | 'general'
  | 'theme'
  | 'notifications'
  | 'mute'
  | 'backup'
  | 'updates';

interface SettingsDialogProps {
  open: boolean;
  theme: ThemeMode;
  webviewFontPreset: WebViewFontPreset;
  minimizeToTray: boolean;
  unifyBackgroundTheme: boolean;
  quietColumnHeaders: boolean;
  sleepHiddenColumns: boolean;
  xPassiveRefreshOnly: boolean;
  backgroundAutoRefresh: boolean;
  memoryLimitMB: number;
  autoCleanCacheLimitMB: number;
  dndSchedule: DndSchedule;
  mutedKeywords: string[];
  alertKeywords: string[];
  notificationPreferences: NotificationPreferences;
  onClose: () => void;
  onSelectTheme: (theme: ThemeMode) => void;
  onSelectWebViewFontPreset: (preset: WebViewFontPreset) => void;
  onFitColumnsToViewport: () => void;
  onUniformColumnWidth: (width: number) => void;
  onApplyZoomAllColumns: (zoomFactor: number) => void;
  onToggleMinimizeToTray: () => void;
  onToggleUnifyBackgroundTheme: () => void;
  onToggleQuietColumnHeaders: () => void;
  onToggleSleepHiddenColumns: () => void;
  onToggleXPassiveRefreshOnly: () => void;
  onToggleBackgroundAutoRefresh: () => void;
  onChangeMemoryLimitMB: (limitMB: number) => void;
  onChangeAutoCleanCacheLimitMB: (limitMB: number) => void;
  onUpdateDndSchedule: (schedule: DndSchedule) => void;
  onUpdateMutedKeywords: (keywords: string[]) => void;
  onUpdateAlertKeywords: (keywords: string[]) => void;
  onUpdateNotificationPreferences: (next: NotificationPreferences) => void;
  onExportWorkspace: () => Promise<boolean>;
  onImportWorkspace: () => Promise<boolean>;
  onExportEncryptedWorkspace: (password: string) => Promise<boolean>;
  onImportEncryptedWorkspace: (password: string) => Promise<boolean>;
  onRestoreBackup: (backupId: string) => Promise<boolean>;
  updateInfo: AppUpdateInfo | null;
  checkingUpdate: boolean;
  startupMs: number | null;
  columnLoadMetrics: ColumnLoadMetric[];
  accountCount: number;
  columnCount: number;
  onCheckUpdate: () => Promise<void>;
  onOpenUpdateRelease: (url: string) => void;
  onOpenFeedback?: () => void;
}

export function SettingsDialog({
  open,
  theme,
  webviewFontPreset,
  minimizeToTray,
  unifyBackgroundTheme,
  quietColumnHeaders,
  sleepHiddenColumns,
  xPassiveRefreshOnly,
  backgroundAutoRefresh,
  memoryLimitMB,
  autoCleanCacheLimitMB,
  dndSchedule,
  mutedKeywords,
  alertKeywords,
  notificationPreferences,
  onClose,
  onSelectTheme,
  onSelectWebViewFontPreset,
  onFitColumnsToViewport,
  onUniformColumnWidth,
  onApplyZoomAllColumns,
  onToggleMinimizeToTray,
  onToggleUnifyBackgroundTheme,
  onToggleQuietColumnHeaders,
  onToggleSleepHiddenColumns,
  onToggleXPassiveRefreshOnly,
  onToggleBackgroundAutoRefresh,
  onChangeMemoryLimitMB,
  onChangeAutoCleanCacheLimitMB,
  onUpdateDndSchedule,
  onUpdateMutedKeywords,
  onUpdateAlertKeywords,
  onUpdateNotificationPreferences,
  onExportWorkspace,
  onImportWorkspace,
  onExportEncryptedWorkspace,
  onImportEncryptedWorkspace,
  onRestoreBackup,
  updateInfo,
  checkingUpdate,
  startupMs,
  columnLoadMetrics,
  accountCount,
  columnCount,
  onCheckUpdate,
  onOpenUpdateRelease,
  onOpenFeedback,
}: SettingsDialogProps) {
  const prevOpenRef = useRef(false);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [alertKeywordsText, setAlertKeywordsText] = useState('');
  const [autoStart, setAutoStart] = useState(false);
  const [autoStartLoaded, setAutoStartLoaded] = useState(false);
  const [confirmingImport, setConfirmingImport] = useState(false);
  const [backups, setBackups] = useState<WorkspaceBackupInfo[]>([]);
  const [confirmingRestoreId, setConfirmingRestoreId] = useState<string | null>(null);
  const [restoringBackupId, setRestoringBackupId] = useState<string | null>(null);
  const [backupPassword, setBackupPassword] = useState('');
  const [memoryMetrics, setMemoryMetrics] = useState<AppMemoryMetrics | null>(null);
  const [loadingMemory, setLoadingMemory] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateDownloadProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const hasNewerUpdate = Boolean(
    updateInfo?.hasUpdate &&
      updateInfo.latestVersion.trim().replace(/^v/i, '') !==
        updateInfo.currentVersion.trim().replace(/^v/i, '')
  );

  useEffect(() => {
    if (!open || !window.desktop) {
      return;
    }
    return window.desktop.onUpdateDownloadProgress((progress) => {
      setUpdateProgress(progress);
    });
  }, [open]);

  const handleDownloadAndInstall = async () => {
    if (!window.desktop || !updateInfo?.downloadUrl) {
      return;
    }
    setUpdateProgress({
      status: 'downloading',
      receivedBytes: 0,
      totalBytes: 0,
      percent: 0,
    });
    try {
      const result = await window.desktop.downloadAndInstallUpdate(
        updateInfo.downloadUrl,
        updateInfo.assetName
      );
      setUpdateProgress(result);
      if (result.status === 'ready') {
        setStatusMessage('アップデーターのダウンロードが完了し、起動しました');
      } else if (result.error) {
        setStatusMessage(null);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? `ダウンロードに失敗しました (${error.message})`
          : 'ダウンロードに失敗しました';
      setUpdateProgress({
        status: 'error',
        receivedBytes: 0,
        totalBytes: 0,
        percent: 0,
        error: message,
      });
      setStatusMessage(null);
    }
  };

  const loadMemoryMetrics = () => {
    if (!window.desktop) {
      return;
    }
    setLoadingMemory(true);
    void window.desktop
      .getMemoryMetrics()
      .then((data) => setMemoryMetrics(data))
      .catch(() => setMemoryMetrics(null))
      .finally(() => setLoadingMemory(false));
  };

  const loadBackupList = () => {
    if (!window.desktop) {
      return;
    }
    void window.desktop
      .listWorkspaceBackups()
      .then((list) => setBackups(list))
      .catch(() => setBackups([]));
  };

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open || !justOpened) {
      return;
    }
    setKeywordsText(mutedKeywords.join('\n'));
    setAlertKeywordsText(alertKeywords.join('\n'));
    setSettingsSearch('');
    setConfirmingImport(false);
    setConfirmingRestoreId(null);
    setBackupPassword('');
    setUpdateProgress((prev) => (prev?.status === 'downloading' ? prev : null));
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
      loadBackupList();
      loadMemoryMetrics();
    }
  }, [open, mutedKeywords]);

  const formatBackupTimestamp = (ts: number): string => {
    const d = new Date(ts);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
  };

  const handleConfirmRestoreBackup = async (backupId: string) => {
    setRestoringBackupId(backupId);
    try {
      const ok = await onRestoreBackup(backupId);
      setConfirmingRestoreId(null);
      if (ok) {
        setStatusMessage('自動バックアップからワークスペース設定を復元しました');
        loadBackupList();
      }
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : 'バックアップの復元に失敗しました'
      );
    } finally {
      setRestoringBackupId(null);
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

  const parsedAlertKeywords = alertKeywordsText
    .split(/[\r\n,、]+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);
  const isAlertKeywordsDirty =
    parsedAlertKeywords.join('\n') !== alertKeywords.join('\n');

  const handleSaveAlertKeywords = (silent = false) => {
    onUpdateAlertKeywords(parsedAlertKeywords);
    if (!silent) {
      setStatusMessage(
        parsedAlertKeywords.length > 0
          ? `キーワードアラートを ${parsedAlertKeywords.length} 件保存しました`
          : 'キーワードアラートをクリアしました'
      );
    }
  };

  const SETTINGS_TABS: Array<{
    id: SettingsTabId;
    label: string;
    icon: typeof Sliders;
    keywords: string;
  }> = [
    {
      id: 'general',
      label: '一般',
      icon: Sliders,
      keywords:
        '一般 常駐 トレイ 自動起動 静音 ヘッダー 休止 メモリ モニター 上限 ガード パフォーマンス 診断 ログ バナー 待機',
    },
    {
      id: 'theme',
      label: 'テーマ',
      icon: Palette,
      keywords:
        'テーマ 色 パレット ダーク ライト フォント 游ゴシック メイリオ カラム 幅 均等 フィット ズーム 倍率 一括',
    },
    {
      id: 'notifications',
      label: '通知',
      icon: Bell,
      keywords:
        '通知 サウンド 音 試聴 サイレント dm リプライ いいね リポスト フォロー おやすみ dnd スケジュール 時間帯',
    },
    {
      id: 'mute',
      label: 'ミュート・アラート',
      icon: Filter,
      keywords: 'ミュート ワード 広告 プロモーション キーワード アラート ハイライト 検知',
    },
    {
      id: 'backup',
      label: 'バックアップ',
      icon: HardDrive,
      keywords: 'バックアップ エクスポート インポート 暗号化 パスワード 復元 履歴 json',
    },
    {
      id: 'updates',
      label: '更新',
      icon: ArrowUpCircle,
      keywords: '更新 アップデート バージョン ダウンロード リリース github',
    },
  ];

  const normalizedSearch = settingsSearch.trim().toLowerCase();
  const matchingTabIds = normalizedSearch
    ? new Set(
        SETTINGS_TABS.filter((tab) =>
          `${tab.label} ${tab.keywords}`.toLowerCase().includes(normalizedSearch)
        ).map((tab) => tab.id)
      )
    : null;

  return (
    <ModalDialog
      open={open}
      title="アプリ設定"
      className="settings-modal"
      onClose={onClose}
    >
      <div className="settings-search-bar">
        <Search size={13} strokeWidth={1.85} className="settings-search-icon" />
        <input
          type="text"
          className="settings-search-input"
          value={settingsSearch}
          onChange={(e) => {
            const next = e.target.value;
            setSettingsSearch(next);
            const q = next.trim().toLowerCase();
            if (q) {
              const firstHit = SETTINGS_TABS.find((tab) =>
                `${tab.label} ${tab.keywords}`.toLowerCase().includes(q)
              );
              if (firstHit && firstHit.id !== activeTab) {
                setActiveTab(firstHit.id);
              }
            }
          }}
          placeholder="設定を検索（例: ズーム、おやすみ、アラート、暗号化…）"
          aria-label="設定を検索"
        />
      </div>
      <div className="settings-shell">
        <nav className="settings-sidebar" role="tablist" aria-label="設定カテゴリ">
          {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
            const isMatched = !matchingTabIds || matchingTabIds.has(id);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                className="settings-nav-item"
                data-active={activeTab === id}
                data-search-match={
                  matchingTabIds ? (isMatched ? 'hit' : 'dim') : undefined
                }
                onClick={() => setActiveTab(id)}
              >
                <Icon size={13} strokeWidth={1.8} className="settings-nav-icon" />
                <span>{label}</span>
                {id === 'updates' && hasNewerUpdate && (
                  <span className="settings-nav-dot" aria-label="アップデートあり" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="modal-body settings-content" role="tabpanel">
        {activeTab === 'general' && (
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

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={sleepHiddenColumns}
                onChange={onToggleSleepHiddenColumns}
              />
              <span>非表示アカウントのカラムを休止してメモリを節約する（再表示時に再読み込み）</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={xPassiveRefreshOnly}
                onChange={onToggleXPassiveRefreshOnly}
              />
              <span>X の自動更新を「新着バナー待機のみ」にして通信負荷を最小化する</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={backgroundAutoRefresh}
                onChange={onToggleBackgroundAutoRefresh}
              />
              <span>最小化・トレイ格納中も自動更新を低頻度（2倍間隔）で継続し、キーワード通知を反応させる</span>
            </label>

            {window.desktop && (
              <div className="pref-row" style={{ marginTop: '6px' }}>
                <div className="pref-row-copy">
                  <span className="pref-row-label">WebView メモリ上限自動ガード</span>
                  <span className="field-hint">
                    合計メモリが上限を超えると非表示休止または高負荷カラムの自動リフレッシュを行います。
                  </span>
                </div>
                <select
                  className="select-input"
                  value={memoryLimitMB}
                  aria-label="WebView メモリ上限自動ガード"
                  onChange={(e) => onChangeMemoryLimitMB(Number(e.target.value))}
                >
                  <option value={0}>オフ</option>
                  <option value={1024}>1.0 GB</option>
                  <option value={1536}>1.5 GB</option>
                  <option value={2048}>2.0 GB</option>
                  <option value={3072}>3.0 GB</option>
                </select>
              </div>
            )}

            {window.desktop && (
              <div className="pref-row" style={{ marginTop: '6px' }}>
                <div className="pref-row-copy">
                  <span className="pref-row-label">起動時キャッシュ自動クリーン上限</span>
                  <span className="field-hint">
                    起動時に合計キャッシュが上限を超えている場合、ログイン状態を維持したままキャッシュのみ自動削除します。
                    {(() => {
                      try {
                        const raw = window.localStorage.getItem(
                          'multitimeline:last-auto-cache-clean'
                        );
                        if (!raw) return '';
                        const parsed = JSON.parse(raw) as {
                          at?: number;
                          freedMB?: number;
                        };
                        if (typeof parsed.at !== 'number') return '';
                        const d = new Date(parsed.at);
                        const stamp = `${d.getMonth() + 1}/${d.getDate()} ${String(
                          d.getHours()
                        ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                        return `（最終実行: ${stamp} · 約 ${parsed.freedMB ?? 0} MB 解放）`;
                      } catch {
                        return '';
                      }
                    })()}
                  </span>
                </div>
                <select
                  className="select-input"
                  value={autoCleanCacheLimitMB}
                  aria-label="起動時キャッシュ自動クリーン上限"
                  onChange={(e) => onChangeAutoCleanCacheLimitMB(Number(e.target.value))}
                >
                  <option value={0}>オフ</option>
                  <option value={300}>300 MB</option>
                  <option value={500}>500 MB</option>
                  <option value={1000}>1.0 GB</option>
                </select>
              </div>
            )}
          </div>

          {window.desktop && (
            <>
              <span className="pref-section-title" style={{ marginTop: '14px' }}>
                メモリ使用量モニター
              </span>
              <div className="pref-card">
                <div className="pref-row">
                  <div className="pref-row-copy">
                    <span className="pref-row-label">
                      {memoryMetrics
                        ? `合計 ${Math.round(memoryMetrics.totalWorkingSetKB / 1024)} MB（WebView ${Math.round(memoryMetrics.webviewWorkingSetKB / 1024)} MB · ${memoryMetrics.processCount} プロセス）`
                        : 'メモリ使用量を取得中…'}
                    </span>
                    <span className="field-hint">
                      動作が重いカラムをキャッシュ無視で再読み込みし、メモリをリフレッシュできます。
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={loadingMemory}
                    onClick={loadMemoryMetrics}
                  >
                    <RefreshCw size={12} strokeWidth={1.8} />
                    <span>更新</span>
                  </button>
                </div>

                {memoryMetrics && memoryMetrics.webviews.length > 0 && (() => {
                  const maxWebviewKB = Math.max(
                    1,
                    ...memoryMetrics.webviews.map((item) => item.workingSetKB)
                  );
                  return (
                  <div className="backup-history-list">
                    {memoryMetrics.webviews.map((wv) => {
                      let hostLabel = wv.url;
                      try {
                        const parsed = new URL(wv.url);
                        hostLabel = `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}`;
                      } catch {
                        // Keep raw url
                      }
                      const mb = Math.round(wv.workingSetKB / 1024);
                      const pct = Math.max(4, Math.min(100, Math.round((wv.workingSetKB / maxWebviewKB) * 100)));
                      const barLevel = mb >= 450 ? 'high' : mb >= 250 ? 'warn' : 'ok';
                      return (
                        <div key={wv.webContentsId} className="backup-history-row">
                          <div className="backup-history-meta">
                            <span className="backup-history-time" title={wv.title}>
                              {wv.title.slice(0, 36)}
                            </span>
                            <span className="backup-history-counts" title={wv.url}>
                              {mb} MB · {hostLabel.slice(0, 38)}
                            </span>
                            <div className="memory-bar-track" aria-hidden="true">
                              <div
                                className="memory-bar-fill"
                                data-level={barLevel}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn backup-restore-btn"
                            onClick={() => {
                              void window.desktop
                                ?.reloadWebContents(wv.webContentsId)
                                .then((ok) => {
                                  if (ok) {
                                    setStatusMessage('カラムをキャッシュ無視で再読み込みしました');
                                    window.setTimeout(loadMemoryMetrics, 1200);
                                  }
                                });
                            }}
                          >
                            <RefreshCw size={11} strokeWidth={1.8} />
                            <span>解放</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  );
                })()}
              </div>
            </>
          )}

          <span className="pref-section-title" style={{ marginTop: '14px' }}>
            起動・カラム読込パフォーマンス診断
          </span>
          <div className="pref-card">
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">
                  {startupMs !== null
                    ? `初回ワークスペース描画: ${startupMs} ms`
                    : '起動時間を計測中…'}
                </span>
                <span className="field-hint">
                  各カラムの直近ページ読み込み所要時間（遅い順）を表示します。
                </span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const report = buildSanitizedDiagnosticReport({
                    appVersion: updateInfo?.currentVersion,
                    platform: window.desktop?.getPlatform(),
                    accountCount,
                    columnCount,
                    startupMs,
                  });
                  void navigator.clipboard
                    .writeText(report)
                    .then(() =>
                      setStatusMessage(
                        `プライバシー保護済みの診断ログをコピーしました（イベント ${getDiagnosticEvents().length} 件）`
                      )
                    )
                    .catch(() => setStatusMessage('診断ログのコピーに失敗しました'));
                }}
                title="URL パラメータやユーザー名を自動マスクした診断レポートをコピー"
              >
                <Copy size={12} strokeWidth={1.8} />
                <span>診断ログコピー</span>
              </button>
            </div>
            {columnLoadMetrics.length > 0 ? (
              <div className="backup-history-list">
                {[...columnLoadMetrics]
                  .sort((a, b) => b.loadMs - a.loadMs)
                  .map((metric) => (
                    <div key={metric.columnId} className="backup-history-row">
                      <div className="backup-history-meta">
                        <span className="backup-history-time">{metric.label}</span>
                        <span className="backup-history-counts">
                          {metric.service.toUpperCase()}
                        </span>
                      </div>
                      <span className="mono-value">
                        {metric.loadMs >= 1000
                          ? `${(metric.loadMs / 1000).toFixed(2)} s`
                          : `${metric.loadMs} ms`}
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <span className="field-hint">
                カラムの読み込みが完了するとここに所要時間が記録されます。
              </span>
            )}
          </div>
        </section>
        )}

        {activeTab === 'theme' && (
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
                      className="theme-mini-window"
                      style={{
                        backgroundColor: meta.previewBg,
                        borderColor: meta.previewBorder,
                      }}
                      aria-hidden="true"
                    >
                      <span
                        className="theme-mini-topbar"
                        style={{
                          backgroundColor: meta.previewSurface,
                          borderBottomColor: meta.previewBorder,
                        }}
                      >
                        <span
                          className="theme-mini-dot"
                          style={{ backgroundColor: meta.previewAccent }}
                        />
                        <span
                          className="theme-mini-pill"
                          style={{ backgroundColor: meta.previewBorder }}
                        />
                      </span>
                      <span className="theme-mini-columns">
                        <span
                          className="theme-mini-col"
                          style={{
                            backgroundColor: meta.previewSurface,
                            borderRightColor: meta.previewBorder,
                          }}
                        >
                          <span
                            className="theme-mini-accent-bar"
                            style={{ backgroundColor: meta.previewAccent }}
                          />
                          <span
                            className="theme-mini-line"
                            style={{ backgroundColor: meta.previewBorder }}
                          />
                          <span
                            className="theme-mini-line theme-mini-line-short"
                            style={{ backgroundColor: meta.previewBorder }}
                          />
                        </span>
                        <span
                          className="theme-mini-col"
                          style={{ backgroundColor: meta.previewBg }}
                        >
                          <span
                            className="theme-mini-line"
                            style={{ backgroundColor: meta.previewBorder }}
                          />
                        </span>
                      </span>
                    </span>
                    <span className="theme-swatch-label">{meta.label}</span>
                    <span className="theme-swatch-sub">
                      {mode === 'dark'
                        ? '低反射ダーク'
                        : mode === 'slate'
                          ? 'ブルーグレー'
                          : mode === 'light'
                            ? '高コントラスト白'
                            : mode === 'paper'
                              ? '目に優しい暖色'
                              : 'OS テーマ自動連動'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <span className="pref-section-title" style={{ marginTop: '14px' }}>
            タイムライン統一フォント
          </span>
          <div className="pref-card">
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">WebView 表示フォント</span>
                <span className="field-hint">
                  X・Bluesky・Reddit 等の表示フォントを統一して読みやすく揃えます。
                </span>
              </div>
              <select
                className="select-input"
                value={webviewFontPreset}
                aria-label="タイムライン統一フォント"
                onChange={(e) =>
                  onSelectWebViewFontPreset(e.target.value as WebViewFontPreset)
                }
              >
                <option value="default">各 SNS の標準フォント</option>
                <option value="yu-gothic">游ゴシック UI（Yu Gothic UI）</option>
                <option value="biz-udpgothic">BIZ UDPゴシック</option>
                <option value="meiryo">メイリオ（Meiryo）</option>
                <option value="system-sans">システムサンセリフ</option>
              </select>
            </div>
          </div>

          <span className="pref-section-title" style={{ marginTop: '14px' }}>
            カラム幅・ズームの一括調整
          </span>
          <div className="pref-card">
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">カラム幅を一括整列</span>
                <span className="field-hint">
                  表示中カラムを画面幅へ均等フィット、または定型幅へ揃えます。
                </span>
              </div>
              <div className="pref-actions-inline">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    onFitColumnsToViewport();
                    setStatusMessage('表示中のカラムを画面幅へ均等フィットしました');
                  }}
                >
                  画面に均等フィット
                </button>
                {[360, 420, 500].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className="btn"
                    onClick={() => {
                      onUniformColumnWidth(w);
                      setStatusMessage(`全カラム幅を ${w}px に揃えました`);
                    }}
                  >
                    {w}px
                  </button>
                ))}
              </div>
            </div>
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">全カラムのズーム倍率を一括同期</span>
                <span className="field-hint">
                  すべてのカラムに同じ文字・表示倍率をまとめて適用します。
                </span>
              </div>
              <div className="pref-actions-inline">
                {[0.8, 0.9, 1, 1.1, 1.2].map((z) => (
                  <button
                    key={z}
                    type="button"
                    className="btn"
                    onClick={() => {
                      onApplyZoomAllColumns(z);
                      setStatusMessage(
                        `全カラムのズーム倍率を ${Math.round(z * 100)}% に統一しました`
                      );
                    }}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
        )}

        {activeTab === 'notifications' && (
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

            <hr className="pref-card-divider" />

            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">通知サウンド</span>
                <span className="field-hint">
                  カスタム効果音を選ぶと OS 標準音をミュートし、控えめなアプリ内サウンドを再生します。
                </span>
              </div>
              <div className="settings-backup-actions">
                <select
                  className="select-input"
                  value={notificationPreferences.soundPreset ?? 'default'}
                  aria-label="通知サウンド"
                  onChange={(e) => {
                    const nextPreset = e.target.value as NotificationSoundPreset;
                    onUpdateNotificationPreferences({
                      ...notificationPreferences,
                      soundPreset: nextPreset,
                    });
                  }}
                >
                  <option value="default">OS 標準音</option>
                  <option value="chime">チャイム（穏やか）</option>
                  <option value="pop">ポップ（軽快）</option>
                  <option value="bell">ベル（クリア）</option>
                  <option value="none">無音</option>
                </select>
                <button
                  type="button"
                  className="btn"
                  disabled={notificationPreferences.soundPreset === 'none'}
                  onClick={() => {
                    const preset = notificationPreferences.soundPreset ?? 'default';
                    if (preset === 'default') {
                      void window.desktop
                        ?.showNotification({
                          title: 'MultiTimeline 通知テスト',
                          body: 'OS 標準の通知サウンドを確認しています',
                          silent: false,
                        })
                        .catch(() => {});
                      return;
                    }
                    playNotificationSound(preset);
                  }}
                  title="選択中の通知サウンドを試聴"
                >
                  <Volume2 size={12} strokeWidth={1.8} />
                  <span>試聴</span>
                </button>
              </div>
            </div>

            <hr className="pref-card-divider" />

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={dndSchedule.enabled}
                onChange={(e) =>
                  onUpdateDndSchedule({
                    ...dndSchedule,
                    enabled: e.target.checked,
                  })
                }
              />
              <span>指定時間帯は自動でおやすみモード（通知停止）にする</span>
            </label>

            {dndSchedule.enabled && (
              <div className="pref-row">
                <div className="pref-row-copy">
                  <span className="pref-row-label">自動停止する時間帯（毎日）</span>
                  <span className="field-hint">
                    例: 23:00 〜 08:00 のように日をまたぐ設定にも対応しています。
                  </span>
                </div>
                <div className="pref-actions-inline">
                  <input
                    type="time"
                    className="select-input"
                    value={dndSchedule.startTime}
                    aria-label="おやすみモード開始時刻"
                    onChange={(e) =>
                      onUpdateDndSchedule({
                        ...dndSchedule,
                        startTime: e.target.value || '23:00',
                      })
                    }
                  />
                  <span>〜</span>
                  <input
                    type="time"
                    className="select-input"
                    value={dndSchedule.endTime}
                    aria-label="おやすみモード終了時刻"
                    onChange={(e) =>
                      onUpdateDndSchedule({
                        ...dndSchedule,
                        endTime: e.target.value || '08:00',
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </section>
        )}

        {activeTab === 'mute' && (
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

          <label
            className="pref-section-title"
            htmlFor="settings-alert-words"
            style={{ marginTop: '14px' }}
          >
            キーワードアラート（強調ハイライト＆デスクトップ通知）
          </label>
          <div className="pref-card">
            <textarea
              id="settings-alert-words"
              className="textarea-input"
              rows={4}
              value={alertKeywordsText}
              onChange={(e) => setAlertKeywordsText(e.target.value)}
              onBlur={() => {
                if (isAlertKeywordsDirty) {
                  handleSaveAlertKeywords(true);
                }
              }}
              placeholder="検知したいポスト本文のキーワードを 1 行に 1 件ずつ入力"
            />
            <div className="settings-inline-footer">
              <span className="field-hint">
                ポスト本文に一致した投稿のみアカウント色で強調表示し、新着時にデスクトップ通知でお知らせします（ユーザー名・ハンドルには反応しません）。
              </span>
              <button
                type="button"
                className={isAlertKeywordsDirty ? 'btn btn-primary' : 'btn'}
                onClick={() => handleSaveAlertKeywords(false)}
              >
                {isAlertKeywordsDirty ? 'アラートを保存*' : 'アラートを保存'}
              </button>
            </div>
            <hr className="pref-card-divider" />
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">キーワード検知時の専用アラート音</span>
                <span className="field-hint">
                  通常の通知音とは別に、キーワード検知時だけの効果音を選べます。
                </span>
              </div>
              <div className="pref-actions-inline">
                <select
                  className="select-input"
                  value={notificationPreferences.alertSoundPreset ?? 'chime'}
                  aria-label="キーワード検知時の専用アラート音"
                  onChange={(e) => {
                    const preset = e.target.value as NotificationSoundPreset;
                    onUpdateNotificationPreferences({
                      ...notificationPreferences,
                      alertSoundPreset: preset,
                    });
                  }}
                >
                  <option value="default">OS 標準音</option>
                  <option value="chime">チャイム（穏やか）</option>
                  <option value="pop">ポップ（軽快）</option>
                  <option value="bell">ベル（クリア）</option>
                  <option value="none">無音</option>
                </select>
                <button
                  type="button"
                  className="btn"
                  disabled={notificationPreferences.alertSoundPreset === 'none'}
                  onClick={() => {
                    const preset = notificationPreferences.alertSoundPreset ?? 'chime';
                    if (preset === 'default') {
                      void window.desktop
                        ?.showNotification({
                          title: 'キーワードアラート音テスト',
                          body: 'OS 標準音でキーワード検知を通知します',
                          silent: false,
                        })
                        .catch(() => {});
                      return;
                    }
                    playNotificationSound(preset);
                  }}
                >
                  <Volume2 size={12} strokeWidth={1.8} />
                  <span>試聴</span>
                </button>
              </div>
            </div>
          </div>
        </section>
        )}

        {activeTab === 'backup' && (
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

            {window.desktop && (
              <>
                <hr className="pref-card-divider" />
                <div className="backup-history-header">
                  <span className="backup-history-title">
                    <Lock size={12} strokeWidth={1.8} />
                    <span>パスワード暗号化バックアップ（AES-256-GCM）</span>
                  </span>
                </div>
                <span className="field-hint">
                  クラウド同期フォルダ等へ安全に保管できるよう、任意パスワード（4文字以上）で暗号化して保存・復元します。
                </span>
                <div className="settings-backup-actions" style={{ alignItems: 'center' }}>
                  <input
                    type="password"
                    className="text-input"
                    style={{ maxWidth: '210px' }}
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder="バックアップ用パスワード"
                    aria-label="暗号化バックアップ用パスワード"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={backupPassword.trim().length < 4}
                    onClick={() => {
                      void onExportEncryptedWorkspace(backupPassword)
                        .then((ok) => {
                          if (ok) {
                            setBackupPassword('');
                            setStatusMessage('暗号化バックアップを書き出しました');
                          }
                        })
                        .catch((err) =>
                          setStatusMessage(
                            err instanceof Error
                              ? err.message
                              : '暗号化エクスポートに失敗しました'
                          )
                        );
                    }}
                  >
                    <Download size={12} strokeWidth={1.8} />
                    <span>暗号化出力</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={backupPassword.trim().length < 1}
                    onClick={() => {
                      void onImportEncryptedWorkspace(backupPassword)
                        .then((ok) => {
                          if (ok) {
                            setBackupPassword('');
                            setStatusMessage('暗号化バックアップから復元しました');
                            loadBackupList();
                          }
                        })
                        .catch((err) =>
                          setStatusMessage(
                            err instanceof Error
                              ? err.message
                              : '暗号化インポートに失敗しました'
                          )
                        );
                    }}
                  >
                    <Upload size={12} strokeWidth={1.8} />
                    <span>復号して復元</span>
                  </button>
                </div>
              </>
            )}

            <hr className="pref-card-divider" />

            <div className="backup-history-header">
              <span className="backup-history-title">
                <History size={12} strokeWidth={1.8} />
                <span>自動世代バックアップ（直近最大 5 世代）</span>
              </span>
            </div>
            {backups.length === 0 ? (
              <span className="field-hint">
                アカウントやカラム構成を変更すると自動で履歴が保存されます。
              </span>
            ) : (
              <div className="backup-history-list">
                {backups.map((item) => (
                  <div key={item.id} className="backup-history-row">
                    <div className="backup-history-meta">
                      <span className="backup-history-time">
                        {formatBackupTimestamp(item.timestamp)}
                      </span>
                      <span className="backup-history-counts">
                        {item.accountCount} アカウント · {item.columnCount} カラム ·{' '}
                        {item.presetCount} プリセット
                      </span>
                    </div>
                    {confirmingRestoreId === item.id ? (
                      <div className="backup-history-actions">
                        <button
                          type="button"
                          className="btn btn-primary backup-restore-btn"
                          disabled={restoringBackupId === item.id}
                          onClick={() => void handleConfirmRestoreBackup(item.id)}
                        >
                          {restoringBackupId === item.id ? '復元中…' : '復元実行'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost backup-restore-btn"
                          onClick={() => setConfirmingRestoreId(null)}
                        >
                          中止
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn backup-restore-btn"
                        onClick={() => setConfirmingRestoreId(item.id)}
                      >
                        <RotateCcw size={11} strokeWidth={1.8} />
                        <span>復元</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        )}

        {activeTab === 'updates' && (
        <section className="pref-section">
          <span className="pref-section-title">バージョン・アップデート</span>
          <div className="pref-card">
            <div className="pref-row">
              <div className="pref-row-copy">
                <span className="pref-row-label">
                  {hasNewerUpdate
                    ? `新バージョン v${updateInfo?.latestVersion} が利用可能`
                    : `現在バージョン${updateInfo ? ` v${updateInfo.currentVersion}` : ''}`}
                </span>
                {updateInfo?.error && (
                  <span className="field-hint">
                    確認できませんでした: {updateInfo.error}
                  </span>
                )}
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
                {hasNewerUpdate && updateInfo?.downloadUrl && window.desktop && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={updateProgress?.status === 'downloading'}
                    onClick={() => void handleDownloadAndInstall()}
                  >
                    <Download size={12} strokeWidth={1.8} />
                    <span>
                      {updateProgress?.status === 'downloading'
                        ? `DL中 ${updateProgress.percent}%`
                        : 'ダウンロードして更新'}
                    </span>
                  </button>
                )}
                {hasNewerUpdate && updateInfo && (
                  <button
                    type="button"
                    className={updateInfo.downloadUrl ? 'btn' : 'btn btn-primary'}
                    onClick={() => onOpenUpdateRelease(updateInfo.releaseUrl)}
                  >
                    <ExternalLink size={12} strokeWidth={1.8} />
                    <span>リリースページ</span>
                  </button>
                )}
              </div>
            </div>

            {hasNewerUpdate && updateProgress && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                <div className="notif-drawer-progress">
                  <div
                    className="notif-drawer-progress-fill"
                    data-complete={updateProgress.status === 'ready'}
                    style={{ width: `${updateProgress.percent}%` }}
                  />
                </div>
                <span className="field-hint">
                  {updateProgress.status === 'downloading'
                    ? `ダウンロード中… ${Math.round(updateProgress.receivedBytes / (1024 * 1024))} MB${updateProgress.totalBytes > 0 ? ` / ${Math.round(updateProgress.totalBytes / (1024 * 1024))} MB` : ''} (${updateProgress.percent}%)`
                    : updateProgress.status === 'ready'
                      ? `ダウンロード完了: ${updateProgress.filePath ?? ''}`
                      : updateProgress.error ?? 'ダウンロードに失敗しました'}
                </span>
              </div>
            )}
          </div>
        </section>
        )}

        {statusMessage && <div className="settings-status">{statusMessage}</div>}
        </div>
      </div>

      <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
        {onOpenFeedback ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onClose();
              onOpenFeedback();
            }}
          >
            <MessageSquare size={12} strokeWidth={1.85} />
            <span>バグ報告・機能要望</span>
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </ModalDialog>
  );
}
