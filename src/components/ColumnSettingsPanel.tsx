import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Minus,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AutoRefreshInterval,
  ServiceKind,
  TimelineColumn,
  UrlBookmark,
} from '../../shared/types';
import {
  COLUMN_ZOOM_STEP,
  MAX_COLUMN_ZOOM,
  MIN_COLUMN_ZOOM,
} from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

interface ColumnSettingsPanelProps {
  open: boolean;
  column: TimelineColumn;
  urlDraft: string;
  urlPlaceholder: string;
  zoomFactor: number;
  autoRefreshRemainingText: string | null;
  autoRefreshOptions: Array<{ value: AutoRefreshInterval; label: string }>;
  index: number;
  totalCount: number;
  currentService: ServiceKind;
  urlBookmarks: UrlBookmark[];
  isCurrentUrlBookmarked: boolean;
  onChangeUrlDraft: (next: string) => void;
  onSubmitUrl: () => void;
  onToggleBookmark: () => void;
  onSelectBookmark: (bookmark: UrlBookmark) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  onChangeCustomLabel: (nextLabel: string) => void;
  onChangeAutoRefresh: (sec: AutoRefreshInterval) => void;
  onToggleCleanMode: (checked: boolean) => void;
  onToggleMediaOnly: (checked: boolean) => void;
  onChangeZoom: (nextZoom: number) => void;
  onMove: (direction: -1 | 1) => void;
  onOpenExternal: () => void;
  onRemove: () => void;
}

export function ColumnSettingsPanel({
  open,
  column,
  urlDraft,
  urlPlaceholder,
  zoomFactor,
  autoRefreshRemainingText,
  autoRefreshOptions,
  index,
  totalCount,
  currentService,
  urlBookmarks,
  isCurrentUrlBookmarked,
  onChangeUrlDraft,
  onSubmitUrl,
  onToggleBookmark,
  onSelectBookmark,
  onRemoveBookmark,
  onChangeCustomLabel,
  onChangeAutoRefresh,
  onToggleCleanMode,
  onToggleMediaOnly,
  onChangeZoom,
  onMove,
  onOpenExternal,
  onRemove,
}: ColumnSettingsPanelProps) {
  return (
    <div
      className="column-settings-accordion"
      data-open={open}
      aria-hidden={!open}
    >
      <div className="column-settings-inner">
        <div className="column-settings-bar">
          <form
            className="column-url-form"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitUrl();
            }}
          >
            <input
              type="text"
              className="text-input"
              value={urlDraft}
              onChange={(e) => onChangeUrlDraft(e.target.value)}
              placeholder={urlPlaceholder}
              aria-label="カスタムURL"
              tabIndex={open ? 0 : -1}
            />
            <button
              type="button"
              className="icon-btn column-bookmark-star"
              data-bookmarked={isCurrentUrlBookmarked}
              onClick={onToggleBookmark}
              tabIndex={open ? 0 : -1}
              title={
                isCurrentUrlBookmarked
                  ? 'このURLをお気に入りから解除'
                  : 'このURLをお気に入りブックマークに保存'
              }
              aria-label={
                isCurrentUrlBookmarked
                  ? 'お気に入りから解除'
                  : 'お気に入りURLに保存'
              }
            >
              <Star
                size={13}
                strokeWidth={1.8}
                fill={isCurrentUrlBookmarked ? 'currentColor' : 'none'}
              />
            </button>
            <button type="submit" className="btn" tabIndex={open ? 0 : -1}>
              移動
            </button>
          </form>

          {urlBookmarks.length > 0 && (() => {
            const ordered = [...urlBookmarks].sort((a, b) => {
              const aMatch = a.service === currentService ? 0 : 1;
              const bMatch = b.service === currentService ? 0 : 1;
              if (aMatch !== bMatch) {
                return aMatch - bMatch;
              }
              return b.createdAt - a.createdAt;
            });
            return (
              <div className="column-bookmarks-section">
                <span className="column-settings-label">お気に入り URL</span>
                <div className="column-bookmarks-list">
                  {ordered.map((bookmark) => (
                    <div key={bookmark.id} className="column-bookmark-chip">
                      <button
                        type="button"
                        className="column-bookmark-select"
                        onClick={() => onSelectBookmark(bookmark)}
                        tabIndex={open ? 0 : -1}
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
                        tabIndex={open ? 0 : -1}
                        title="お気に入りから削除"
                        aria-label={`${bookmark.label} を削除`}
                      >
                        <X size={10} strokeWidth={2} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="column-settings-row">
            <span className="column-settings-label">ラベル</span>
            <div className="column-label-input-wrap">
              <input
                type="text"
                className="text-input"
                value={column.customLabel ?? ''}
                maxLength={40}
                onChange={(e) => onChangeCustomLabel(e.target.value)}
                placeholder="任意ラベル（例: 技術ニュース）"
                aria-label="カラムの任意ラベル"
                tabIndex={open ? 0 : -1}
              />
              {column.customLabel && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onChangeCustomLabel('')}
                  tabIndex={open ? 0 : -1}
                  title="ラベルをクリア"
                  aria-label="ラベルをクリア"
                >
                  <X size={12} strokeWidth={1.9} />
                </button>
              )}
            </div>
          </div>

          <div className="column-settings-row">
            <span className="column-settings-label">
              自動更新
              {autoRefreshRemainingText !== null && (
                <>
                  {' '}
                  <span className="mono-value">（残り {autoRefreshRemainingText}）</span>
                </>
              )}
            </span>
            <select
              className="select-input"
              value={column.autoRefreshSec}
              tabIndex={open ? 0 : -1}
              onChange={(e) =>
                onChangeAutoRefresh(Number(e.target.value) as AutoRefreshInterval)
              }
            >
              {autoRefreshOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          {currentService === 'x' && column.autoRefreshSec > 0 && (
            <div className="field-hint" style={{ marginTop: '-4px' }}>
              X ではページ全体を再読み込みせず「新しいポストを表示」のみ安全に更新します。
            </div>
          )}

          <div className="column-settings-row">
            <label className="checkbox-row" style={{ fontSize: '11.5px' }}>
              <input
                type="checkbox"
                checked={Boolean(column.cleanMode)}
                tabIndex={open ? 0 : -1}
                onChange={(e) => onToggleCleanMode(e.target.checked)}
              />
              <span>クリーン表示（広告・ミュートワード非表示）</span>
            </label>
          </div>

          <div className="column-settings-row">
            <label className="checkbox-row" style={{ fontSize: '11.5px' }}>
              <input
                type="checkbox"
                checked={Boolean(column.mediaOnly)}
                tabIndex={open ? 0 : -1}
                onChange={(e) => onToggleMediaOnly(e.target.checked)}
              />
              <span>メディアのみ抽出（画像・動画付きポストのみ表示）</span>
            </label>
          </div>

          <div className="column-settings-row">
            <span className="column-settings-label">ズーム</span>
            <div className="column-zoom-controls">
              <button
                type="button"
                className="icon-btn"
                onClick={() => onChangeZoom(zoomFactor - COLUMN_ZOOM_STEP)}
                disabled={zoomFactor <= MIN_COLUMN_ZOOM}
                tabIndex={open ? 0 : -1}
                title="縮小 (-5%)"
                aria-label="縮小"
              >
                <Minus size={12} strokeWidth={1.9} />
              </button>
              <input
                type="range"
                className="column-zoom-range"
                min={Math.round(MIN_COLUMN_ZOOM * 100)}
                max={Math.round(MAX_COLUMN_ZOOM * 100)}
                step={Math.round(COLUMN_ZOOM_STEP * 100)}
                value={Math.round(zoomFactor * 100)}
                tabIndex={open ? 0 : -1}
                aria-label="カラムズーム倍率"
                onChange={(e) => onChangeZoom(Number(e.target.value) / 100)}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => onChangeZoom(zoomFactor + COLUMN_ZOOM_STEP)}
                disabled={zoomFactor >= MAX_COLUMN_ZOOM}
                tabIndex={open ? 0 : -1}
                title="拡大 (+5%)"
                aria-label="拡大"
              >
                <Plus size={12} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                className="column-zoom-reset"
                data-modified={zoomFactor !== 1}
                onClick={() => onChangeZoom(1)}
                tabIndex={open ? 0 : -1}
                title="クリックで 100% にリセット（Ctrl+ホイールでも変更可能）"
              >
                {Math.round(zoomFactor * 100)}%
              </button>
            </div>
          </div>

          <div className="column-settings-row">
            <span className="column-settings-label">
              幅 <span className="mono-value">{column.width}px</span>
            </span>
            <div className="column-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={() => onMove(-1)}
                disabled={index === 0}
                tabIndex={open ? 0 : -1}
                title="左へ移動"
                aria-label="左へ移動"
              >
                <ArrowLeft size={14} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onMove(1)}
                disabled={index === totalCount - 1}
                tabIndex={open ? 0 : -1}
                title="右へ移動"
                aria-label="右へ移動"
              >
                <ArrowRight size={14} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onOpenExternal}
                tabIndex={open ? 0 : -1}
                title="外部ブラウザで開く"
                aria-label="外部ブラウザで開く"
              >
                <ExternalLink size={14} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onRemove}
                tabIndex={open ? 0 : -1}
                title="このカラムを削除"
                aria-label="このカラムを削除"
              >
                <Trash2 size={14} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
