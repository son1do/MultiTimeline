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

const CLICK_ZOOM_STEPS = [1, 1.75, 2.5] as const;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export function MediaGalleryOverlay({
  gallery,
  onClose,
  onNotify,
}: MediaGalleryOverlayProps) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [usingFallbackByIdx, setUsingFallbackByIdx] = useState<Record<number, boolean>>({});
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(
    null
  );

  useEffect(() => {
    if (!gallery) {
      return;
    }
    setIndex(
      Math.max(0, Math.min(gallery.images.length - 1, gallery.initialIndex))
    );
    setZoom(1);
    setUsingFallbackByIdx({});
    setNaturalSize(null);
  }, [gallery]);

  useEffect(() => {
    setNaturalSize(null);
  }, [index]);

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
        setZoom(1);
        setIndex((prev) => (prev - 1 + gallery.images.length) % gallery.images.length);
      } else if (event.key === 'ArrowRight' && gallery.images.length > 1) {
        event.preventDefault();
        setZoom(1);
        setIndex((prev) => (prev + 1) % gallery.images.length);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((prev) => Math.min(MAX_ZOOM, Math.round((prev + 0.25) * 100) / 100));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoom((prev) => Math.max(MIN_ZOOM, Math.round((prev - 0.25) * 100) / 100));
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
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

  const primaryUrl = gallery.images[index] ?? gallery.images[0];
  const fallbackUrl = gallery.fallbackImages?.[index];
  const currentUrl =
    usingFallbackByIdx[index] && fallbackUrl ? fallbackUrl : primaryUrl;
  const total = gallery.images.length;

  const cycleClickZoom = () => {
    setZoom((prev) => {
      const nextStep = CLICK_ZOOM_STEPS.find((step) => step > prev + 0.05);
      return nextStep ?? 1;
    });
  };

  const handleCopy = async () => {
    if (!window.desktop || copying) {
      return;
    }
    setCopying(true);
    try {
      const ok = await window.desktop.copyImageFromUrl(
        currentUrl,
        gallery.webContentsId
      );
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
      const ok = await window.desktop.saveImageFromUrl(
        currentUrl,
        gallery.service,
        gallery.webContentsId
      );
      if (ok) {
        onNotify('画像を原寸で保存しました', 'success');
      }
    } catch {
      onNotify('画像の保存に失敗しました', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const zoomedImageStyle: React.CSSProperties | undefined =
    zoom > 1
      ? {
          maxWidth: 'none',
          maxHeight: 'none',
          width: naturalSize
            ? `${Math.round(naturalSize.width * Math.min(zoom, 1) + (naturalSize.width * (zoom - 1)))}px`
            : `${Math.round(zoom * 85)}vw`,
          height: 'auto',
        }
      : undefined;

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
        <div className="media-gallery-meta">
          <span className="media-gallery-counter">
            {index + 1} / {total}
          </span>
          {naturalSize && (
            <span className="media-gallery-resolution">
              {naturalSize.width} × {naturalSize.height}
            </span>
          )}
          {zoom > 1 && (
            <span className="media-gallery-resolution">
              {Math.round(zoom * 100)}%
            </span>
          )}
        </div>
        <div className="media-gallery-actions">
          <button
            type="button"
            className="media-gallery-btn"
            onClick={cycleClickZoom}
            title={zoom > 1 ? 'ズーム切替（ホイールでも可）' : '拡大（ホイールでも可）'}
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
        data-zoomed={zoom > 1}
        onWheel={(event) => {
          if (event.deltaY === 0) {
            return;
          }
          if (zoom === 1 || event.ctrlKey) {
            event.preventDefault();
            const delta = event.deltaY < 0 ? 0.25 : -0.25;
            setZoom((prev) =>
              Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round((prev + delta) * 100) / 100))
            );
          }
        }}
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
              setZoom(1);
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
            style={zoomedImageStyle}
            onLoad={(event) => {
              const img = event.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                setNaturalSize({
                  width: img.naturalWidth,
                  height: img.naturalHeight,
                });
              }
            }}
            onError={() => {
              if (!usingFallbackByIdx[index] && fallbackUrl && fallbackUrl !== primaryUrl) {
                setUsingFallbackByIdx((prev) => ({ ...prev, [index]: true }));
              }
            }}
            onClick={cycleClickZoom}
          />
        </div>

        {total > 1 && (
          <button
            type="button"
            className="media-gallery-nav media-gallery-nav-next"
            onClick={() => {
              setZoom(1);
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
          {gallery.images.map((url, idx) => {
            const thumbSrc =
              usingFallbackByIdx[idx] && gallery.fallbackImages?.[idx]
                ? gallery.fallbackImages[idx]
                : url;
            return (
              <button
                key={`${url}-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === index}
                className="media-gallery-thumb"
                data-active={idx === index}
                onClick={() => {
                  setZoom(1);
                  setIndex(idx);
                }}
              >
                <img src={thumbSrc} alt={`サムネイル ${idx + 1}`} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
