import type { ServiceKind } from '../../../shared/types';

export const CAN_SAFE_AUTO_REFRESH_SCRIPT = `
(() => {
  if (window.scrollY > 48) {
    return false;
  }

  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement) {
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return false;
    }
    if (active.getAttribute('contenteditable') === 'true' || active.closest('[contenteditable="true"]')) {
      return false;
    }
  }

  if (document.querySelector('[role="dialog"]')) {
    return false;
  }

  return true;
})();
`;

export function buildReadOnlyKeyGuardScript(
  enabled: boolean,
  service: ServiceKind = 'x'
): string {
  const blockedKeys =
    service === 'bluesky'
      ? ['n', 'l', 'r']
      : ['n', 'l', 't', 'r', 'b', 'm'];

  return `
(() => {
  window.__mtReadOnlyGuard = ${enabled ? 'true' : 'false'};
  window.__mtReadOnlyBlockedKeys = new Set(${JSON.stringify(blockedKeys)});
  if (window.__mtReadOnlyGuardInstalled) {
    return;
  }
  window.__mtReadOnlyGuardInstalled = true;
  window.addEventListener(
    'keydown',
    (event) => {
      if (!window.__mtReadOnlyGuard) {
        return;
      }
      const target = event.target;
      const isEditable =
        target &&
        typeof target === 'object' &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (typeof target.closest === 'function' && Boolean(target.closest('[contenteditable="true"]'))));

      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      if (isEditable || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (window.__mtReadOnlyBlockedKeys && window.__mtReadOnlyBlockedKeys.has(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
})();
`;
}

export function buildCleanFilterScript(
  enabled: boolean,
  keywords: string[],
  service: ServiceKind = 'x'
): string {
  const normalizedKeywords = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  const sig = `${service}:${enabled ? '1' : '0'}:${normalizedKeywords.join('|')}`;
  const cellSelector =
    service === 'x'
      ? '[data-testid="cellInnerDiv"]'
      : service === 'bluesky'
        ? '[data-testid^="feedItem-"], [data-testid^="postThreadItem-"]'
        : service === 'mastodon'
          ? 'article, .status__wrapper'
          : 'article';
  const textSelector =
    service === 'x'
      ? '[data-testid="tweetText"]'
      : service === 'bluesky'
        ? '[data-testid="postText"]'
        : service === 'mastodon'
          ? '.status__content'
          : 'article';

  return `
(() => {
  window.__mtCleanFilterConfig = {
    enabled: ${enabled ? 'true' : 'false'},
    keywords: ${JSON.stringify(normalizedKeywords)},
    sig: ${JSON.stringify(sig)},
    isX: ${service === 'x' ? 'true' : 'false'},
    cellSelector: ${JSON.stringify(cellSelector)},
    textSelector: ${JSON.stringify(textSelector)},
  };

  const applyFilter = () => {
    const cfg = window.__mtCleanFilterConfig;
    const cells = document.querySelectorAll(cfg.cellSelector);
    for (const cell of cells) {
      if (cell.getAttribute('data-mt-filter-sig') === cfg.sig) {
        continue;
      }

      if (!cfg.enabled) {
        if (cell.getAttribute('data-mt-hidden') === '1') {
          cell.style.display = '';
          cell.removeAttribute('data-mt-hidden');
        }
        cell.setAttribute('data-mt-filter-sig', cfg.sig);
        continue;
      }

      let shouldHide = false;

      if (cfg.isX) {
        shouldHide = Boolean(cell.querySelector('[data-testid="placementTracking"]'));
        if (!shouldHide) {
          const spans = cell.querySelectorAll('span');
          for (const span of spans) {
            const text = (span.textContent || '').trim();
            if (text === 'プロモーション' || text === 'Promoted' || text === 'Ad') {
              shouldHide = true;
              break;
            }
          }
        }
      }

      if (!shouldHide && cfg.keywords.length > 0) {
        const textEl = cell.querySelector(cfg.textSelector) || cell;
        const lower = (textEl.textContent || '').toLowerCase();
        for (const kw of cfg.keywords) {
          if (lower.includes(kw)) {
            shouldHide = true;
            break;
          }
        }
      }

      if (shouldHide) {
        cell.style.display = 'none';
        cell.setAttribute('data-mt-hidden', '1');
      } else if (cell.getAttribute('data-mt-hidden') === '1') {
        cell.style.display = '';
        cell.removeAttribute('data-mt-hidden');
      }
      cell.setAttribute('data-mt-filter-sig', cfg.sig);
    }
  };

  if (!window.__mtCleanFilterObserver) {
    let timer = null;
    const scheduleApply = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        applyFilter();
      }, 200);
    };
    const observer = new MutationObserver(scheduleApply);
    observer.observe(document.body, { childList: true, subtree: true });
    window.__mtCleanFilterObserver = observer;
  }

  applyFilter();
})();
`;
}
