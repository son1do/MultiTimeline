import { useEffect } from 'react';
import type { AppShortcutAction } from '../../shared/types';

export function useAppShortcuts(executeShortcut: (action: AppShortcutAction) => void) {
  useEffect(() => {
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
        executeShortcut({ type: 'reload-all' });
        return;
      }

      if (!event.shiftKey && key === 'n') {
        event.preventDefault();
        executeShortcut({ type: 'add-column' });
        return;
      }

      if (event.shiftKey && key === 'n') {
        event.preventDefault();
        executeShortcut({ type: 'toggle-notification-history' });
        return;
      }

      if (event.shiftKey && key === 't') {
        event.preventDefault();
        executeShortcut({ type: 'scroll-all-top' });
        return;
      }

      if (event.shiftKey && key === 'l') {
        event.preventDefault();
        executeShortcut({ type: 'toggle-active-readonly' });
        return;
      }

      if (event.shiftKey && key === 'p') {
        event.preventDefault();
        executeShortcut({ type: 'open-quick-post' });
        return;
      }

      if (!event.shiftKey && key === 'k') {
        event.preventDefault();
        executeShortcut({ type: 'open-cross-search' });
        return;
      }

      if (!event.shiftKey && key === 'f') {
        event.preventDefault();
        executeShortcut({ type: 'find-in-column' });
        return;
      }

      if (!event.shiftKey && (key === '/' || key === '?')) {
        event.preventDefault();
        executeShortcut({ type: 'open-shortcuts-help' });
        return;
      }

      if (!event.shiftKey && /^[1-9]$/.test(key)) {
        event.preventDefault();
        executeShortcut({
          type: 'focus-column',
          index: Number.parseInt(key, 10) - 1,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const unsubscribeDesktopShortcut = window.desktop?.onAppShortcut(executeShortcut);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unsubscribeDesktopShortcut?.();
    };
  }, [executeShortcut]);
}
