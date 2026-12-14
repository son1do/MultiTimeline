import type { RefObject } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

interface ColumnFindBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  activeMatch: number;
  totalMatches: number;
  onChangeQuery: (nextQuery: string) => void;
  onFindStep: (forward: boolean) => void;
  onClose: () => void;
}

export function ColumnFindBar({
  inputRef,
  query,
  activeMatch,
  totalMatches,
  onChangeQuery,
  onFindStep,
  onClose,
}: ColumnFindBarProps) {
  const hasQuery = query.trim().length > 0;

  return (
    <div className="column-find-bar" role="search" aria-label="カラム内テキスト検索">
      <Search size={12} strokeWidth={1.85} className="column-find-icon" />
      <input
        ref={inputRef}
        type="text"
        className="column-find-input"
        value={query}
        placeholder="カラム内を検索…"
        onChange={(e) => onChangeQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) {
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            onFindStep(!e.shiftKey);
          }
        }}
      />
      {hasQuery && (
        <span className="column-find-count">
          {totalMatches > 0 ? `${activeMatch} / ${totalMatches}` : '0 件'}
        </span>
      )}
      <button
        type="button"
        className="icon-btn"
        disabled={!hasQuery}
        onClick={() => onFindStep(false)}
        title="前へ (Shift+Enter)"
        aria-label="前の一致へ"
      >
        <ChevronUp size={13} strokeWidth={1.85} />
      </button>
      <button
        type="button"
        className="icon-btn"
        disabled={!hasQuery}
        onClick={() => onFindStep(true)}
        title="次へ (Enter)"
        aria-label="次の一致へ"
      >
        <ChevronDown size={13} strokeWidth={1.85} />
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={onClose}
        title="検索を閉じる (Esc)"
        aria-label="検索を閉じる"
      >
        <X size={13} strokeWidth={1.85} />
      </button>
    </div>
  );
}
