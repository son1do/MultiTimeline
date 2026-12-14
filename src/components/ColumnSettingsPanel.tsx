import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AutoRefreshInterval, TimelineColumn } from '../../shared/types';
import {
  COLUMN_ZOOM_STEP,
  MAX_COLUMN_ZOOM,
  MIN_COLUMN_ZOOM,
} from '../../shared/types';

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
  onChangeUrlDraft: (next: string) => void;
  onSubmitUrl: () => void;
  onChangeCustomLabel: (nextLabel: string) => void;
  onChangeAutoRefresh: (sec: AutoRefreshInterval) => void;
  onToggleCleanMode: (checked: boolean) => void;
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
  onChangeUrlDraft,
  onSubmitUrl,
  onChangeCustomLabel,
  onChangeAutoRefresh,
  onToggleCleanMode,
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
            <button type="submit" className="btn" tabIndex={open ? 0 : -1}>
              移動
            </button>
          </form>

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
