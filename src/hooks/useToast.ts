import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info' | 'warning';

export interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
  paused?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

const MAX_VISIBLE_TOASTS = 3;

function inferToastTone(message: string): ToastTone {
  if (/失敗|オフライン|エラー|警告|できませ|無効/.test(message)) {
    return 'warning';
  }
  if (/保存|復元|既読|追加|作成|複製|統一|揃え|完了|再読み込み|戻しました|オン|オフ|切り替え|復帰|展開/.test(message)) {
    return 'success';
  }
  return 'info';
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const seqRef = useRef(0);
  const timersRef = useRef<Map<number, { timerId: number; expiresAt: number; remainingMs: number }>>(
    new Map()
  );

  const clearTimer = useCallback((id: number) => {
    const entry = timersRef.current.get(id);
    if (entry) {
      window.clearTimeout(entry.timerId);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id?: number) => {
      if (typeof id === 'number') {
        clearTimer(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
        return;
      }
      for (const entry of timersRef.current.values()) {
        window.clearTimeout(entry.timerId);
      }
      timersRef.current.clear();
      setToasts([]);
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: number, delayMs: number) => {
      clearTimer(id);
      const safeDelay = Math.max(150, delayMs);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, safeDelay);
      timersRef.current.set(id, {
        timerId,
        expiresAt: Date.now() + safeDelay,
        remainingMs: safeDelay,
      });
    },
    [clearTimer]
  );

  const pauseToast = useCallback((id: number) => {
    const entry = timersRef.current.get(id);
    if (!entry) {
      return;
    }
    window.clearTimeout(entry.timerId);
    const remainingMs = Math.max(250, entry.expiresAt - Date.now());
    timersRef.current.set(id, { ...entry, timerId: -1, remainingMs });
    setToasts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, paused: true } : item))
    );
  }, []);

  const resumeToast = useCallback(
    (id: number) => {
      const entry = timersRef.current.get(id);
      if (!entry) {
        return;
      }
      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, paused: false } : item))
      );
      scheduleDismiss(id, entry.remainingMs);
    },
    [scheduleDismiss]
  );

  const showToast = useCallback(
    (
      message: string,
      action?: { label: string; onClick: () => void },
      tone?: ToastTone
    ) => {
      const id = ++seqRef.current;
      const durationMs = action ? 4500 : 2000;
      const nextToast: ToastState = {
        id,
        message,
        tone: tone ?? inferToastTone(message),
        durationMs,
        paused: false,
        actionLabel: action?.label,
        onAction: action?.onClick,
      };
      setToasts((prev) => {
        const next = [...prev, nextToast];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          for (const item of evicted) {
            clearTimer(item.id);
          }
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });
      scheduleDismiss(id, durationMs);
    },
    [clearTimer, scheduleDismiss]
  );

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const entry of activeTimers.values()) {
        window.clearTimeout(entry.timerId);
      }
      activeTimers.clear();
    };
  }, []);

  return {
    toasts,
    toastState: toasts[toasts.length - 1] ?? null,
    showToast,
    dismissToast,
    pauseToast,
    resumeToast,
  };
}
