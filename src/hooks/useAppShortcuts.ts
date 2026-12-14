import { useEffect, useRef } from 'react';
import type { AppShortcutAction } from '../../shared/types';

function getShortcutActionKey(action: AppShortcutAction): string {
  return action.type === 'focus-column'
    ? `${action.type}:${action.index}`
    : action.type;
}

export function useAppShortcuts(executeShortcut: (action: AppShortcutAction) => void) {
  const lastActionRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    const dispatchDeduped = (action: AppShortcutAction) => {
      const now = Date.now();
      const key = getShortcutActionKey(action);
      if (lastActionRef.current.key === key && now - lastActionRef.current.at < 80) {
        return;
      }
      lastActionRef.current = { key, at: now };
      executeShortcut(action);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (!event.shiftKey && key === 'r') {
        event.preventDefault();
        dispatchDeduped({ type: 'reload-all' });
        return;
      }

      if (!event.shiftKey && key === 'n') {
        event.preventDefault();
        dispatchDeduped({ type: 'add-column' });
        return;
      }

      if (event.shiftKey && key === 'n') {
        event.preventDefault();
        dispatchDeduped({ type: 'toggle-notification-history' });
        return;
      }

      if (event.shiftKey && key === 't') {
        event.preventDefault();
        dispatchDeduped({ type: 'scroll-all-top' });
        return;
      }

      if (event.shiftKey && key === 'l') {
        event.preventDefault();
        dispatchDeduped({ type: 'toggle-active-readonly' });
        return;
      }

      if (event.shiftKey && key === 'p') {
        event.preventDefault();
        dispatchDeduped({ type: 'open-quick-post' });
        return;
      }

      if (!event.shiftKey && key === 'k') {
        event.preventDefault();
        dispatchDeduped({ type: 'open-cross-search' });
        return;
      }

      if (!event.shiftKey && key === 'f') {
        event.preventDefault();
        dispatchDeduped({ type: 'find-in-column' });
        return;
      }

      if (!event.shiftKey && (key === '/' || key === '?')) {
        event.preventDefault();
        dispatchDeduped({ type: 'open-shortcuts-help' });
        return;
      }

      if (!event.shiftKey && /^[1-9]$/.test(key)) {
        event.preventDefault();
        dispatchDeduped({
          type: 'focus-column',
          index: Number.parseInt(key, 10) - 1,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const unsubscribeDesktopShortcut = window.desktop?.onAppShortcut(dispatchDeduped);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unsubscribeDesktopShortcut?.();
    };
  }, [executeShortcut]);
}
