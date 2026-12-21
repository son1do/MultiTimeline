import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info' | 'warning';

export interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
  actionLabel?: string;
  onAction?: () => void;
}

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
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastState(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      action?: { label: string; onClick: () => void },
      tone?: ToastTone
    ) => {
      const durationMs = action ? 4500 : 1800;
      setToastState({
        id: Date.now() + Math.random(),
        message,
        tone: tone ?? inferToastTone(message),
        durationMs,
        actionLabel: action?.label,
        onAction: action?.onClick,
      });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToastState(null);
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return { toastState, showToast, dismissToast };
}
