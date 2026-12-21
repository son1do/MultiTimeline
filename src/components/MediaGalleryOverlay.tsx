import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaGalleryPayload } from '../../shared/types';

interface MediaGalleryOverlayProps {
  gallery: MediaGalleryPayload | null;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

const ZOOM_LEVELS = [1, 1.75, 2.5] as const;

export function MediaGalleryOverlay({
  gallery,
  onClose,
  onNotify,
}: MediaGalleryOverlayProps) {
  const [index, setIndex] = useState(0);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    if (!gallery) {
      return;
    }
    setIndex(
      Math.max(0, Math.min(gallery.images.length - 1, gallery.initialIndex))
    );
    setZoomIdx(0);
  }, [gallery]);

  useEffect(() => {
    if (!gallery) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' && gallery.images.length > 1) {
        event.preventDefault();
        setZoomIdx(0);
        setIndex((prev) => (prev - 1 + gallery.images.length) % gallery.images.length);
      } else if (event.key === 'ArrowRight' && gallery.images.length > 1) {
        event.preventDefault();
        setZoomIdx(0);
        setIndex((prev) => (prev + 1) % gallery.images.length);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoomIdx((prev) => Math.min(ZOOM_LEVELS.length - 1, prev + 1));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoomIdx((prev) => Math.max(0, prev - 1));
      } else if (event.key === '0') {
        event.preventDefault();
        setZoomIdx(0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [gallery, onClose]);

  if (!gallery || gallery.images.length === 0) {
    return null;
  }

  const currentUrl = gallery.images[index] ?? gallery.images[0];
  const zoom = ZOOM_LEVELS[zoomIdx];
  const total = gallery.images.length;

  const handleCopy = async () => {
    if (!window.desktop || copying) {
      return;
    }
    setCopying(true);
    try {
      const ok = await window.desktop.copyImageFromUrl(currentUrl);
      onNotify(
        ok ? '画像をクリップボードにコピーしました' : '画像のコピーに失敗しました',
        ok ? 'success' : 'warning'
      );
    } catch {
      onNotify('画像のコピーに失敗しました', 'warning');
    } finally {
      setCopying(false);
    }
  };

  const handleSave = async () => {
    if (!window.desktop || saving) {
      return;
    }
    setSaving(true);
    try {
      const ok = await window.desktop.saveImageFromUrl(currentUrl, gallery.service);
      if (ok) {
        onNotify('画像を原寸で保存しました', 'success');
      }
    } catch {
      onNotify('画像の保存に失敗しました', 'warning');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="media-gallery-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="マルチ画像ギャラリー"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="media-gallery-toolbar">
        <span className="media-gallery-counter">
          {index + 1} / {total}
          {zoom > 1 ? ` · ${Math.round(zoom * 100)}%` : ''}
        </span>
        <div className="media-gallery-actions">
          <button
            type="button"
            className="media-gallery-btn"
            onClick={() =>
              setZoomIdx((prev) => (prev + 1) % ZOOM_LEVELS.length)
            }
            title={zoom > 1 ? 'ズーム切替' : '拡大'}
          >
            {zoom > 1 ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            className="media-gallery-btn"
            disabled={copying}
            onClick={() => void handleCopy()}
            title="クリップボードへコピー"
          >
            <Copy size={15} />
            <span>コピー</span>
          </button>
          <button
            type="button"
            className="media-gallery-btn"
            disabled={saving}
            onClick={() => void handleSave()}
            title="原寸で保存"
          >
            <Download size={15} />
            <span>保存</span>
          </button>
          <button
            type="button"
            className="media-gallery-btn"
            onClick={() => {
              if (window.desktop) {
                void window.desktop.openExternal(currentUrl);
              } else {
                window.open(currentUrl, '_blank', 'noopener,noreferrer');
              }
            }}
            title="外部ブラウザで開く"
          >
            <ExternalLink size={15} />
          </button>
          <button
            type="button"
            className="media-gallery-btn media-gallery-close"
            onClick={onClose}
            title="閉じる (Esc)"
            aria-label="ギャラリーを閉じる"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div
        className="media-gallery-stage"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
      >
        {total > 1 && (
          <button
            type="button"
            className="media-gallery-nav media-gallery-nav-prev"
            onClick={() => {
              setZoomIdx(0);
              setIndex((prev) => (prev - 1 + total) % total);
            }}
            title="前の画像 (←)"
            aria-label="前の画像"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        <div className="media-gallery-image-wrap" data-zoomed={zoom > 1}>
          <img
            src={currentUrl}
            alt={`画像 ${index + 1} / ${total}`}
            className="media-gallery-image"
            style={{ transform: `scale(${zoom})` }}
            onClick={() =>
              setZoomIdx((prev) => (prev + 1) % ZOOM_LEVELS.length)
            }
          />
        </div>

        {total > 1 && (
          <button
            type="button"
            className="media-gallery-nav media-gallery-nav-next"
            onClick={() => {
              setZoomIdx(0);
              setIndex((prev) => (prev + 1) % total);
            }}
            title="次の画像 (→)"
            aria-label="次の画像"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {total > 1 && (
        <div className="media-gallery-thumbs" role="tablist" aria-label="画像一覧">
          {gallery.images.map((url, idx) => (
            <button
              key={`${url}-${idx}`}
              type="button"
              role="tab"
              aria-selected={idx === index}
              className="media-gallery-thumb"
              data-active={idx === index}
              onClick={() => {
                setZoomIdx(0);
                setIndex(idx);
              }}
            >
              <img src={url} alt={`サムネイル ${idx + 1}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
