import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkspaceState } from '../../shared/types';

interface UseDeckNavigationParams {
  workspace: WorkspaceState | null;
  hiddenAccountIds: string[];
  activeColumnId: string | null;
  setActiveColumnId: (columnId: string | null) => void;
}

export function useDeckNavigation({
  workspace,
  hiddenAccountIds,
  activeColumnId,
  setActiveColumnId,
}: UseDeckNavigationParams) {
  const deckStageRef = useRef<HTMLElement | null>(null);
  const [isNarrowWindow, setIsNarrowWindow] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 560
  );
  const [presetSwitching, setPresetSwitching] = useState(false);
  const prevActivePresetIdRef = useRef<string | null>(null);
  const [scrollFade, setScrollFade] = useState({ left: false, right: false });
  const [deckMinimap, setDeckMinimap] = useState({
    overflowing: false,
    viewportLeftPct: 0,
    viewportWidthPct: 100,
  });

  const deckScrollSaveTimerRef = useRef<number | null>(null);
  const minimapDraggedRef = useRef(false);
  const lastRestoredPresetRef = useRef<string | null>(null);
  const activeColumnIdRef = useRef<string | null>(null);
  activeColumnIdRef.current = activeColumnId;

  useEffect(() => {
    const handleResize = () => {
      setIsNarrowWindow(window.innerWidth <= 560);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const currentId = workspace?.activePresetId ?? null;
    if (!currentId) {
      return;
    }
    if (prevActivePresetIdRef.current && prevActivePresetIdRef.current !== currentId) {
      setPresetSwitching(true);
      const timer = window.setTimeout(() => {
        setPresetSwitching(false);
      }, 140);
      prevActivePresetIdRef.current = currentId;
      return () => {
        window.clearTimeout(timer);
      };
    }
    prevActivePresetIdRef.current = currentId;
  }, [workspace?.activePresetId]);

  const updateScrollFade = useCallback(() => {
    const stage = deckStageRef.current;
    if (!stage) {
      return;
    }
    const left = stage.scrollLeft > 4;
    const right = stage.scrollLeft + stage.clientWidth < stage.scrollWidth - 4;
    setScrollFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
    const overflowing = stage.scrollWidth > stage.clientWidth + 8;
    const viewportLeftPct =
      stage.scrollWidth > 0 ? (stage.scrollLeft / stage.scrollWidth) * 100 : 0;
    const viewportWidthPct =
      stage.scrollWidth > 0
        ? Math.min(100, (stage.clientWidth / stage.scrollWidth) * 100)
        : 100;
    setDeckMinimap((prev) =>
      prev.overflowing === overflowing &&
      Math.abs(prev.viewportLeftPct - viewportLeftPct) < 0.4 &&
      Math.abs(prev.viewportWidthPct - viewportWidthPct) < 0.4
        ? prev
        : { overflowing, viewportLeftPct, viewportWidthPct }
    );
  }, []);

  const persistDeckScrollPosition = useCallback(
    (presetId: string, scrollLeft: number, currentActiveColId: string | null) => {
      if (!presetId) {
        return;
      }
      try {
        const raw = window.localStorage.getItem('multitimeline:deck-scroll-by-preset');
        const map = (raw ? JSON.parse(raw) : {}) as Record<
          string,
          { scrollLeft: number; activeColumnId?: string | null }
        >;
        map[presetId] = {
          scrollLeft: Math.max(0, Math.round(scrollLeft)),
          activeColumnId: currentActiveColId,
        };
        window.localStorage.setItem(
          'multitimeline:deck-scroll-by-preset',
          JSON.stringify(map)
        );
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  useEffect(() => {
    const currentPresetId =
      workspace?.activePresetId ?? workspace?.presets?.[0]?.id ?? '';
    const stage = deckStageRef.current;
    if (!currentPresetId || !stage || !activeColumnId) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistDeckScrollPosition(currentPresetId, stage.scrollLeft, activeColumnId);
    }, 180);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activeColumnId, workspace?.activePresetId, workspace?.presets, persistDeckScrollPosition]);

  useEffect(() => {
    const stage = deckStageRef.current;
    if (!stage) {
      return;
    }
    const currentPresetId =
      workspace?.activePresetId ?? workspace?.presets?.[0]?.id ?? '';
    const handleScroll = () => {
      updateScrollFade();
      if (!currentPresetId) {
        return;
      }
      if (deckScrollSaveTimerRef.current !== null) {
        window.clearTimeout(deckScrollSaveTimerRef.current);
      }
      const nextScrollLeft = stage.scrollLeft;
      deckScrollSaveTimerRef.current = window.setTimeout(() => {
        deckScrollSaveTimerRef.current = null;
        persistDeckScrollPosition(
          currentPresetId,
          nextScrollLeft,
          activeColumnIdRef.current
        );
      }, 150);
    };
    updateScrollFade();
    const observer = new ResizeObserver(() => {
      updateScrollFade();
    });
    observer.observe(stage);
    stage.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      observer.disconnect();
      stage.removeEventListener('scroll', handleScroll);
      if (deckScrollSaveTimerRef.current !== null) {
        window.clearTimeout(deckScrollSaveTimerRef.current);
        deckScrollSaveTimerRef.current = null;
      }
    };
  }, [updateScrollFade, persistDeckScrollPosition, workspace, hiddenAccountIds]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    const currentPresetId =
      workspace.activePresetId ?? workspace.presets?.[0]?.id ?? '';
    if (!currentPresetId || lastRestoredPresetRef.current === currentPresetId) {
      return;
    }
    lastRestoredPresetRef.current = currentPresetId;
    try {
      const raw = window.localStorage.getItem('multitimeline:deck-scroll-by-preset');
      if (!raw) {
        return;
      }
      const map = JSON.parse(raw) as Record<
        string,
        { scrollLeft?: number; activeColumnId?: string | null }
      >;
      const saved = map[currentPresetId];
      if (!saved) {
        return;
      }
      if (
        saved.activeColumnId &&
        workspace.columns.some((c) => c.id === saved.activeColumnId)
      ) {
        setActiveColumnId(saved.activeColumnId);
      }
      if (typeof saved.scrollLeft === 'number' && saved.scrollLeft > 0) {
        const targetLeft = saved.scrollLeft;
        window.requestAnimationFrame(() => {
          const stage = deckStageRef.current;
          if (stage) {
            stage.scrollLeft = targetLeft;
            updateScrollFade();
          }
        });
      }
    } catch {
      // Ignore malformed stored scroll state
    }
  }, [workspace, updateScrollFade, setActiveColumnId]);

  return {
    deckStageRef,
    isNarrowWindow,
    presetSwitching,
    scrollFade,
    deckMinimap,
    minimapDraggedRef,
  };
}
