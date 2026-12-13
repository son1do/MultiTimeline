import {
  Copy,
  Expand,
  ExternalLink,
  Lock,
  LockOpen,
  LogIn,
  Minimize2,
  RefreshCw,
  Search,
  Shrink,
  Trash2,
} from 'lucide-react';

interface ColumnHeaderMenuProps {
  x: number;
  y: number;
  readOnly: boolean;
  zoomFactor: number;
  isExpanded: boolean;
  onClose: () => void;
  onReload: () => void;
  onDuplicate: () => void;
  onOpenFind: () => void;
  onToggleExpand: () => void;
  onToggleReadOnly: () => void;
  onResetZoom: () => void;
  onOpenLoginWindow: () => void;
  onOpenExternal: () => void;
  onRemove: () => void;
}

export function ColumnHeaderMenu({
  x,
  y,
  readOnly,
  zoomFactor,
  isExpanded,
  onClose,
  onReload,
  onDuplicate,
  onOpenFind,
  onToggleExpand,
  onToggleReadOnly,
  onResetZoom,
  onOpenLoginWindow,
  onOpenExternal,
  onRemove,
}: ColumnHeaderMenuProps) {
  return (
    <div
      className="column-context-menu"
      style={{ left: `${x}px`, top: `${y}px` }}
      role="menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onReload();
        }}
      >
        <RefreshCw size={12} strokeWidth={1.8} />
        <span>再読み込み</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onDuplicate();
        }}
      >
        <Copy size={12} strokeWidth={1.8} />
        <span>このカラムを複製</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onToggleExpand();
        }}
      >
        {isExpanded ? (
          <Shrink size={12} strokeWidth={1.8} />
        ) : (
          <Expand size={12} strokeWidth={1.8} />
        )}
        <span>{isExpanded ? '元のカラム幅に戻す' : 'ウィンドウ全体へ拡大'}</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenFind();
        }}
      >
        <Search size={12} strokeWidth={1.8} />
        <span>カラム内を検索 (Ctrl+F)</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onToggleReadOnly();
        }}
      >
        {readOnly ? (
          <LockOpen size={12} strokeWidth={1.8} />
        ) : (
          <Lock size={12} strokeWidth={1.8} />
        )}
        <span>{readOnly ? '閲覧専用ロックを解除' : '閲覧専用ロックを有効化'}</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        disabled={zoomFactor === 1}
        onClick={() => {
          onClose();
          onResetZoom();
        }}
      >
        <Minimize2 size={12} strokeWidth={1.8} />
        <span>ズームを 100% に戻す</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenLoginWindow();
        }}
      >
        <LogIn size={12} strokeWidth={1.8} />
        <span>独立ウィンドウでログインを開く</span>
      </button>
      <button
        type="button"
        className="column-context-item"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenExternal();
        }}
      >
        <ExternalLink size={12} strokeWidth={1.8} />
        <span>外部ブラウザで開く</span>
      </button>
      <div className="column-context-divider" role="separator" />
      <button
        type="button"
        className="column-context-item column-context-item-danger"
        role="menuitem"
        onClick={() => {
          onClose();
          onRemove();
        }}
      >
        <Trash2 size={12} strokeWidth={1.8} />
        <span>このカラムを削除</span>
      </button>
    </div>
  );
}
