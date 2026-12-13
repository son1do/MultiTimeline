import { nativeTheme, session } from 'electron';
import * as fsSync from 'node:fs';
import type {
  AccountProfile,
  ResolvedTheme,
  ThemeMode,
  WorkspaceState,
} from '../shared/types';
import { getAccountService } from '../shared/types';

export function getWindowBackgroundColor(resolvedTheme: ResolvedTheme): string {
  switch (resolvedTheme) {
    case 'slate':
      return '#0d1117';
    case 'light':
      return '#f6f6f3';
    case 'paper':
      return '#f3efe6';
    default:
      return '#0b0c0e';
  }
}

export function getTitleBarOverlayOptions(resolvedTheme: ResolvedTheme) {
  switch (resolvedTheme) {
    case 'slate':
      return { color: '#131a24', symbolColor: '#93a4bc', height: 41 };
    case 'light':
      return { color: '#f6f6f3', symbolColor: '#525866', height: 41 };
    case 'paper':
      return { color: '#f3efe6', symbolColor: '#5e574c', height: 41 };
    default:
      return { color: '#121417', symbolColor: '#98a1b0', height: 41 };
  }
}

export function loadInitialThemeSync(workspacePath: string): {
  resolvedTheme: ResolvedTheme;
  themeMode: ThemeMode;
} {
  let themeMode: ThemeMode = 'dark';
  try {
    if (fsSync.existsSync(workspacePath)) {
      const raw = fsSync.readFileSync(workspacePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (
        parsed.theme === 'dark' ||
        parsed.theme === 'slate' ||
        parsed.theme === 'light' ||
        parsed.theme === 'paper' ||
        parsed.theme === 'system'
      ) {
        themeMode = parsed.theme;
      }
    }
  } catch {
    // Fallback to dark theme
  }

  const resolvedTheme: ResolvedTheme =
    themeMode === 'system'
      ? nativeTheme.shouldUseDarkColors
        ? 'dark'
        : 'light'
      : themeMode;

  nativeTheme.themeSource =
    themeMode === 'system'
      ? 'system'
      : resolvedTheme === 'light' || resolvedTheme === 'paper'
        ? 'light'
        : 'dark';

  return { resolvedTheme, themeMode };
}

export async function syncNativeThemeAndXCookies(params: {
  resolvedTheme: ResolvedTheme;
  themeMode?: ThemeMode;
  accounts: AccountProfile[];
  workspacePath: string;
  onFallbackAccountsLoaded?: (accounts: AccountProfile[]) => void;
}): Promise<void> {
  const { resolvedTheme, themeMode, workspacePath, onFallbackAccountsLoaded } = params;
  const isDark = resolvedTheme === 'dark' || resolvedTheme === 'slate';
  nativeTheme.themeSource =
    themeMode === 'system' ? 'system' : isDark ? 'dark' : 'light';

  const nightModeValue = isDark ? '2' : '0';
  const expirationDate = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365;
  let accountsSource = params.accounts;
  if (accountsSource.length === 0) {
    try {
      if (fsSync.existsSync(workspacePath)) {
        const raw = fsSync.readFileSync(workspacePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
        if (Array.isArray(parsed.accounts)) {
          accountsSource = parsed.accounts;
          onFallbackAccountsLoaded?.(parsed.accounts);
        }
      }
    } catch {
      // Ignore fallback read errors
    }
  }
  const xAccounts = accountsSource.filter((acc) => getAccountService(acc) === 'x');
  await Promise.all(
    xAccounts.map(async (acc) => {
      try {
        const targetSession = session.fromPartition(acc.partition);
        const targets: Array<{ url: string; domain: string }> = [
          { url: 'https://x.com', domain: '.x.com' },
          { url: 'https://twitter.com', domain: '.twitter.com' },
        ];
        await Promise.all(
          targets.map(async ({ url, domain }) => {
            await targetSession.cookies.remove(url, 'night_mode').catch(() => {});
            await targetSession.cookies
              .set({
                url,
                domain,
                name: 'night_mode',
                value: nightModeValue,
                path: '/',
                secure: true,
                sameSite: 'no_restriction',
                expirationDate,
              })
              .catch(() => {});
          })
        );
      } catch {
        // Ignore cookie sync errors for individual partitions
      }
    })
  );
}
