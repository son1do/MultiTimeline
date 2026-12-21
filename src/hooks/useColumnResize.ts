import { useEffect, useRef, useState } from 'react';

const MIN_COLUMN_WIDTH = 320;
const MAX_COLUMN_WIDTH = 760;
const SNAP_STEP_PX = 40;
const MAGNETIC_SNAP_THRESHOLD_PX = 6;

interface UseColumnResizeParams {
  columnId: string;
  currentWidth: number;
  onUpdateWidth: (columnId: string, width: number) => void;
  onResizeStateChange: (isResizing: boolean) => void;
}

export function useColumnResize({
  columnId,
  currentWidth,
  onUpdateWidth,
  onResizeStateChange,
}: UseColumnResizeParams) {
  const [isResizing, setIsResizing] = useState(false);
  const [isSnapped, setIsSnapped] = useState(false);
  const [resizeHudY, setResizeHudY] = useState(120);
  const cleanupResizeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupResizeRef.current?.();
      cleanupResizeRef.current = null;
    };
  }, []);

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    cleanupResizeRef.current?.();

    const startX = event.clientX;
    const startWidth = currentWidth;
    const parentEl = event.currentTarget.parentElement;
    const updateHudY = (clientY: number) => {
      const columnRect = parentEl?.getBoundingClientRect();
      if (!columnRect) {
        return;
      }
      const relativeY = clientY - columnRect.top;
      const clampedY = Math.max(46, Math.min(columnRect.height - 32, relativeY));
      setResizeHudY(Math.round(clampedY));
    };

    updateHudY(event.clientY);
    setIsSnapped(startWidth % SNAP_STEP_PX === 0);
    setIsResizing(true);
    onResizeStateChange(true);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      updateHudY(moveEvent.clientY);
      const rawWidth = Math.min(
        MAX_COLUMN_WIDTH,
        Math.max(MIN_COLUMN_WIDTH, Math.round(startWidth + (moveEvent.clientX - startX)))
      );

      let nextWidth = rawWidth;
      let snapped = false;

      if (moveEvent.shiftKey) {
        nextWidth = Math.min(
          MAX_COLUMN_WIDTH,
          Math.max(
            MIN_COLUMN_WIDTH,
            Math.round(rawWidth / SNAP_STEP_PX) * SNAP_STEP_PX
          )
        );
        snapped = true;
      } else if (!moveEvent.altKey) {
        const nearest = Math.round(rawWidth / SNAP_STEP_PX) * SNAP_STEP_PX;
        if (
          nearest >= MIN_COLUMN_WIDTH &&
          nearest <= MAX_COLUMN_WIDTH &&
          Math.abs(rawWidth - nearest) <= MAGNETIC_SNAP_THRESHOLD_PX
        ) {
          nextWidth = nearest;
          snapped = true;
        }
      }

      setIsSnapped(snapped);
      onUpdateWidth(columnId, nextWidth);
    };

    const finishResize = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
      window.removeEventListener('blur', finishResize);
      cleanupResizeRef.current = null;
      setIsResizing(false);
      setIsSnapped(false);
      onResizeStateChange(false);
    };

    cleanupResizeRef.current = finishResize;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
    window.addEventListener('blur', finishResize);
  };

  return {
    isResizing,
    isSnapped,
    resizeHudY,
    handleResizePointerDown,
  };
}
