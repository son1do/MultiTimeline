import type {
  ResolvedTheme,
  ServiceKind,
  WebViewFontPreset,
} from '../../../shared/types';

const SURFACE_PALETTES: Record<
  ResolvedTheme,
  {
    isDark: boolean;
    bg: string;
    bgGlass: string;
    surface: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    scrollTrack: string;
    scrollThumb: string;
  }
> = {
  dark: {
    isDark: true,
    bg: '#101215',
    bgGlass: 'rgba(16, 18, 21, 0.92)',
    surface: '#171a1f',
    border: '#22262e',
    textPrimary: '#eceef2',
    textSecondary: '#8b949e',
    scrollTrack: '#101215',
    scrollThumb: '#2c313b',
  },
  slate: {
    isDark: true,
    bg: '#111720',
    bgGlass: 'rgba(17, 23, 32, 0.92)',
    surface: '#192230',
    border: '#232f40',
    textPrimary: '#e8eef7',
    textSecondary: '#8ea0b8',
    scrollTrack: '#111720',
    scrollThumb: '#2d3b50',
  },
  light: {
    isDark: false,
    bg: '#ffffff',
    bgGlass: 'rgba(255, 255, 255, 0.94)',
    surface: '#f3f3ef',
    border: '#e2e2dc',
    textPrimary: '#0f1419',
    textSecondary: '#536471',
    scrollTrack: '#f6f6f3',
    scrollThumb: '#c8c8c0',
  },
  paper: {
    isDark: false,
    bg: '#faf7f0',
    bgGlass: 'rgba(250, 247, 240, 0.94)',
    surface: '#efe9dc',
    border: '#ddd6c8',
    textPrimary: '#1f1c17',
    textSecondary: '#665e52',
    scrollTrack: '#f3efe6',
    scrollThumb: '#cbc3b4',
  },
};

export function getUnifiedSurfaceCss(
  service: ServiceKind,
  resolvedTheme: ResolvedTheme
): string {
  const { isDark, bg, bgGlass, border, scrollTrack, scrollThumb } =
    SURFACE_PALETTES[resolvedTheme];

  const baseCss = `
    html,
    body {
      background-color: ${bg} !important;
    }

    ::-webkit-scrollbar {
      width: 8px !important;
      height: 8px !important;
    }

    ::-webkit-scrollbar-track {
      background: ${scrollTrack} !important;
    }

    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb} !important;
      border-radius: 4px !important;
    }
  `;

  if (service === 'x') {
    const overrides = isDark
      ? `
        html,
        body,
        #react-root,
        #react-root > div,
        main[role="main"],
        [data-testid="primaryColumn"],
        [data-testid="primaryColumn"] > div,
        [data-testid="primaryColumn"] .r-kemksi,
        [data-testid="primaryColumn"] .r-yfoy6g,
        [data-testid="primaryColumn"] [role="tablist"],
        [style*="background-color: rgb(0, 0, 0)"],
        [style*="background-color: rgb(21, 32, 43)"] {
          background-color: ${bg} !important;
        }

        [data-testid="primaryColumn"] .r-5zmot,
        [style*="background-color: rgba(0, 0, 0, 0.6"],
        [style*="background-color: rgba(0, 0, 0, 0.7"],
        [style*="background-color: rgba(0, 0, 0, 0.8"],
        [style*="background-color: rgba(21, 32, 43, 0.7"],
        [style*="background-color: rgba(21, 32, 43, 0.8"] {
          background-color: ${bgGlass} !important;
        }

        [data-testid="primaryColumn"],
        [data-testid="cellInnerDiv"] > div > div {
          border-color: ${border} !important;
        }
      `
      : `
        html,
        body,
        #react-root,
        #react-root > div,
        main[role="main"],
        [data-testid="primaryColumn"],
        [data-testid="primaryColumn"] > div,
        [data-testid="primaryColumn"] .r-14lw9ot,
        [data-testid="primaryColumn"] [role="tablist"],
        [style*="background-color: rgb(255, 255, 255)"] {
          background-color: ${bg} !important;
        }

        [style*="background-color: rgba(255, 255, 255, 0.8"],
        [style*="background-color: rgba(255, 255, 255, 0.9"] {
          background-color: ${bgGlass} !important;
        }

        [data-testid="primaryColumn"],
        [data-testid="cellInnerDiv"] > div > div {
          border-color: ${border} !important;
        }
      `;
    return `${baseCss}\n${overrides}`;
  }

  if (service === 'bluesky') {
    const overrides = isDark
      ? `
        html,
        body,
        #root,
        #root > div,
        main[role="main"],
        [style*="background-color: rgb(0, 0, 0)"],
        [style*="background-color: rgb(22, 30, 39)"],
        [style*="background-color: rgb(21, 24, 28)"],
        [style*="background-color: rgb(20, 23, 26)"] {
          background-color: ${bg} !important;
        }

        header[style*="background-color: rgba(0, 0, 0, 0.8"],
        header[style*="background-color: rgba(22, 30, 39, 0.8"] {
          background-color: ${bgGlass} !important;
        }

        [style*="border-color: rgb(46, 64, 82)"],
        [style*="border-color: rgb(47, 51, 54)"],
        [style*="border-bottom-color: rgb(46, 64, 82)"],
        [style*="border-bottom-color: rgb(47, 51, 54)"] {
          border-color: ${border} !important;
        }
      `
      : `
        html,
        body,
        #root,
        #root > div,
        main[role="main"],
        [style*="background-color: rgb(255, 255, 255)"] {
          background-color: ${bg} !important;
        }

        header[style*="background-color: rgba(255, 255, 255, 0.8"],
        header[style*="background-color: rgba(255, 255, 255, 0.9"] {
          background-color: ${bgGlass} !important;
        }

        [style*="border-color: rgb(212, 219, 226)"],
        [style*="border-bottom-color: rgb(212, 219, 226)"] {
          border-color: ${border} !important;
        }
      `;
    return `${baseCss}\n${overrides}`;
  }

  if (service === 'instagram') {
    const overrides = `
      html,
      body,
      [id^="mount_0_0"],
      section,
      main[role="main"] {
        background-color: ${bg} !important;
      }

      header,
      article {
        border-color: ${border} !important;
      }
    `;
    return `${baseCss}\n${overrides}`;
  }

  if (service === 'reddit') {
    const overrides = `
      html,
      body,
      shreddit-app,
      main,
      .main-container,
      shreddit-feed {
        background-color: ${bg} !important;
      }

      shreddit-post,
      hr {
        border-color: ${border} !important;
      }
    `;
    return `${baseCss}\n${overrides}`;
  }

  if (service === 'tumblr') {
    const overrides = `
      html,
      body,
      #root,
      #base-container,
      main {
        background-color: ${bg} !important;
      }
    `;
    return `${baseCss}\n${overrides}`;
  }

  return baseCss;
}

export function getForcedSurfaceCss(
  service: ServiceKind,
  resolvedTheme: ResolvedTheme
): string {
  const {
    isDark,
    bg,
    bgGlass,
    surface,
    border,
    textPrimary,
    textSecondary,
    scrollTrack,
    scrollThumb,
  } = SURFACE_PALETTES[resolvedTheme];

  if (service !== 'x') {
    return getUnifiedSurfaceCss(service, resolvedTheme);
  }

  const base = `
    html,
    body {
      color-scheme: ${isDark ? 'dark' : 'light'} !important;
      background-color: ${bg} !important;
      color: ${textPrimary} !important;
    }

    ::-webkit-scrollbar {
      width: 8px !important;
      height: 8px !important;
    }

    ::-webkit-scrollbar-track {
      background: ${scrollTrack} !important;
    }

    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb} !important;
      border-radius: 4px !important;
    }
  `;

  if (!isDark) {
    return `${base}
      /* Force-convert dark X surfaces to light / paper theme */
      #react-root,
      #react-root > div,
      main[role="main"],
      [data-testid="primaryColumn"],
      [data-testid="primaryColumn"] > div,
      [data-testid="primaryColumn"] > div > div,
      [data-testid="primaryColumn"] section,
      [data-testid="primaryColumn"] article,
      [data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
      [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div,
      [data-testid="primaryColumn"] [role="tablist"],
      [data-testid="primaryColumn"] [role="tablist"] > div,
      [data-testid="primaryColumn"] .r-kemksi,
      [style*="background-color: rgb(0, 0, 0)"],
      [style*="background-color: rgb(21, 32, 43)"] {
        background-color: ${bg} !important;
      }

      [data-testid="primaryColumn"] [style*="background-color: rgba(0, 0, 0"],
      [data-testid="primaryColumn"] [style*="background-color: rgba(21, 32, 43"],
      [data-testid="primaryColumn"] > div > div:first-child {
        background-color: ${bgGlass} !important;
      }

      [data-testid="SearchBox_Search_Input_label"],
      form[role="search"] > div,
      [style*="background-color: rgb(22, 24, 28)"],
      [style*="background-color: rgb(32, 35, 39)"],
      [style*="background-color: rgb(39, 51, 64)"],
      [style*="background-color: rgb(25, 39, 52)"] {
        background-color: ${surface} !important;
      }

      /* Primary & secondary text legibility */
      [data-testid="primaryColumn"] [data-testid="tweetText"],
      [data-testid="primaryColumn"] [data-testid="tweetText"] span,
      [data-testid="primaryColumn"] [data-testid="User-Name"] > div:first-child span,
      [data-testid="primaryColumn"] [role="tab"],
      [data-testid="primaryColumn"] [role="tab"] span,
      [data-testid="primaryColumn"] h1,
      [data-testid="primaryColumn"] h2,
      [data-testid="primaryColumn"] h3,
      [data-testid="primaryColumn"] input,
      [data-testid="primaryColumn"] textarea,
      [data-testid="primaryColumn"] [contenteditable="true"],
      [data-testid="primaryColumn"] .r-1nao33i,
      [data-testid="primaryColumn"] .r-vlxjld,
      [style*="color: rgb(231, 233, 234)"],
      [style*="color: rgb(247, 249, 249)"] {
        color: ${textPrimary} !important;
      }

      [style*="color: rgb(113, 118, 123)"],
      [style*="color: rgb(139, 152, 165)"] {
        color: ${textSecondary} !important;
      }

      [data-testid="primaryColumn"] a[href] span[style*="color: rgb(29, 155, 240)"],
      [data-testid="primaryColumn"] a[style*="color: rgb(29, 155, 240)"] {
        color: #1d9bf0 !important;
      }

      [data-testid="primaryColumn"] svg {
        color: ${textSecondary};
      }

      [data-testid="primaryColumn"] [data-testid="app-bar-back"] svg,
      [data-testid="primaryColumn"] [aria-label="戻る"] svg,
      [data-testid="primaryColumn"] [aria-label="Back"] svg {
        color: ${textPrimary} !important;
      }

      /* Keep primary compose buttons legible */
      [data-testid="tweetButtonInline"],
      [data-testid="tweetButton"] {
        background-color: #0f1419 !important;
        color: #ffffff !important;
      }

      [data-testid="tweetButtonInline"] span,
      [data-testid="tweetButton"] span {
        color: #ffffff !important;
      }

      /* Borders */
      [data-testid="primaryColumn"],
      [data-testid="primaryColumn"] div,
      [data-testid="primaryColumn"] section,
      [data-testid="primaryColumn"] article,
      [data-testid="primaryColumn"] nav,
      [data-testid="primaryColumn"] header,
      [data-testid="cellInnerDiv"] > div > div,
      [style*="border-color: rgb(47, 51, 54)"],
      [style*="border-color: rgb(56, 68, 77)"],
      [style*="border-bottom-color: rgb(47, 51, 54)"],
      [style*="border-bottom-color: rgb(56, 68, 77)"] {
        border-color: ${border} !important;
      }

      [data-testid="primaryColumn"] [role="separator"] {
        background-color: ${border} !important;
      }
    `;
  }

  return `${base}
    /* Force-convert light X surfaces to dark / slate theme */
    #react-root,
    #react-root > div,
    main[role="main"],
    [data-testid="primaryColumn"],
    [data-testid="primaryColumn"] > div,
    [data-testid="primaryColumn"] > div > div,
    [data-testid="primaryColumn"] section,
    [data-testid="primaryColumn"] article,
    [data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
    [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div,
    [data-testid="primaryColumn"] [role="tablist"],
    [data-testid="primaryColumn"] [role="tablist"] > div,
    [data-testid="primaryColumn"] [role="navigation"],
    [data-testid="primaryColumn"] [role="navigation"] > div,
    [data-testid="primaryColumn"] > div > div:first-child a,
    [data-testid="primaryColumn"] > div > div:first-child button,
    [data-testid="primaryColumn"] .r-14lw9ot,
    [style*="background-color: rgb(255, 255, 255)"] {
      background-color: ${bg} !important;
    }

    [data-testid="primaryColumn"] [style*="background-color: rgba(255, 255, 255"],
    [data-testid="primaryColumn"] > div > div:first-child {
      background-color: ${bgGlass} !important;
    }

    [data-testid="SearchBox_Search_Input_label"],
    form[role="search"] > div,
    [style*="background-color: rgb(239, 243, 244)"],
    [style*="background-color: rgb(247, 249, 249)"] {
      background-color: ${surface} !important;
    }

    [data-testid="primaryColumn"] [data-testid="tweetText"],
    [data-testid="primaryColumn"] [data-testid="tweetText"] span,
    [data-testid="primaryColumn"] [data-testid="User-Name"] > div:first-child span,
    [data-testid="primaryColumn"] [role="tab"],
    [data-testid="primaryColumn"] [role="tab"] span,
    [data-testid="primaryColumn"] h1,
    [data-testid="primaryColumn"] h2,
    [data-testid="primaryColumn"] h3,
    [data-testid="primaryColumn"] input,
    [data-testid="primaryColumn"] textarea,
    [data-testid="primaryColumn"] [contenteditable="true"],
    [data-testid="primaryColumn"] .r-18jsvk2,
    [style*="color: rgb(15, 20, 25)"] {
      color: ${textPrimary} !important;
    }

    [style*="color: rgb(83, 100, 113)"] {
      color: ${textSecondary} !important;
    }

    /* Borders & 1px hairline dividers */
    [data-testid="primaryColumn"],
    [data-testid="primaryColumn"] div,
    [data-testid="primaryColumn"] section,
    [data-testid="primaryColumn"] article,
    [data-testid="primaryColumn"] nav,
    [data-testid="primaryColumn"] header,
    [data-testid="cellInnerDiv"] > div > div,
    [style*="border-color: rgb(239, 243, 244)"],
    [style*="border-bottom-color: rgb(239, 243, 244)"],
    [style*="border-color: rgb(207, 217, 222)"] {
      border-color: ${border} !important;
    }

    [data-testid="primaryColumn"] [role="separator"],
    [data-testid="primaryColumn"] .r-gu4em3,
    [data-testid="primaryColumn"] .r-1bnu78o {
      background-color: ${border} !important;
    }
  `;
}

export function buildDetectPagePolarityScript(service: ServiceKind): string {
  const serviceLiteral = JSON.stringify(service);
  return `
    (() => {
      try {
        const service = ${serviceLiteral};
        const parseRgbLuminance = (value) => {
          if (!value || typeof value !== 'string') return null;
          const m = value.match(/rgba?\\((\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\)/i);
          if (!m) return null;
          const alpha = m[4] !== undefined ? Number(m[4]) : 1;
          if (!Number.isFinite(alpha) || alpha < 0.2) return null;
          const r = Number(m[1]);
          const g = Number(m[2]);
          const b = Number(m[3]);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };

        const docEl = document.documentElement;
        const body = document.body;

        if (service === 'x' && body) {
          const inlineBgLum = parseRgbLuminance(body.style && body.style.backgroundColor);
          if (inlineBgLum !== null) {
            return inlineBgLum < 128 ? 'dark' : 'light';
          }
        }

        if (service === 'bluesky' && docEl) {
          if (docEl.classList.contains('theme--dark') || docEl.classList.contains('theme--dim')) {
            return 'dark';
          }
          if (docEl.classList.contains('theme--light')) {
            return 'light';
          }
        }

        const scheme = (docEl && docEl.style && docEl.style.colorScheme) || '';
        if (/dark/i.test(scheme) && !/light/i.test(scheme)) {
          return 'dark';
        }
        if (/light/i.test(scheme) && !/dark/i.test(scheme)) {
          return 'light';
        }

        const sampleSelectors =
          service === 'x'
            ? ['[data-testid="tweetText"]', 'article span', 'main h2', 'body']
            : service === 'bluesky'
              ? ['main [data-testid="postText"]', 'main span', 'body']
              : ['main p', 'article', 'main', 'body'];

        for (const sel of sampleSelectors) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const textLum = parseRgbLuminance(window.getComputedStyle(el).color);
          if (textLum === null) continue;
          if (textLum >= 165) return 'dark';
          if (textLum <= 95) return 'light';
        }

        return 'unknown';
      } catch {
        return 'unknown';
      }
    })();
  `;
}

const WEBVIEW_FONT_STACKS: Record<Exclude<WebViewFontPreset, 'default'>, string> = {
  'yu-gothic':
    '"Yu Gothic UI", "Yu Gothic", "Hiragino Kaku Gothic ProN", "Segoe UI", sans-serif',
  'biz-udpgothic':
    '"BIZ UDPGothic", "Yu Gothic UI", "Meiryo", "Segoe UI", sans-serif',
  meiryo: '"Meiryo", "Yu Gothic UI", "Segoe UI", sans-serif',
  'system-sans':
    'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Yu Gothic UI", sans-serif',
};

export function getWebViewFontCss(preset: WebViewFontPreset | undefined): string | null {
  if (!preset || preset === 'default') {
    return null;
  }
  const stack = WEBVIEW_FONT_STACKS[preset];
  if (!stack) {
    return null;
  }
  return `
    html,
    body,
    button,
    input,
    textarea,
    select,
    article,
    p,
    [data-testid="tweetText"],
    [data-testid="postText"] {
      font-family: ${stack} !important;
    }

    code,
    pre,
    kbd,
    samp {
      font-family: ui-monospace, SFMono-Regular, Consolas, "Cascadia Mono", monospace !important;
    }
  `;
}

