import type { AccentColorId, ThemeMode } from './types';

export const THEME_META: Record<
  ThemeMode,
  {
    label: string;
    isDark: boolean;
    previewBg: string;
    previewSurface: string;
    previewAccent: string;
    previewBorder: string;
  }
> = {
  dark: {
    label: 'Obsidian',
    isDark: true,
    previewBg: '#101215',
    previewSurface: '#171a1f',
    previewAccent: '#5e8ef7',
    previewBorder: '#2c313b',
  },
  slate: {
    label: 'Midnight Slate',
    isDark: true,
    previewBg: '#111720',
    previewSurface: '#192230',
    previewAccent: '#6ea2f8',
    previewBorder: '#2a394e',
  },
  light: {
    label: 'Crisp Light',
    isDark: false,
    previewBg: '#ffffff',
    previewSurface: '#ecece7',
    previewAccent: '#2563eb',
    previewBorder: '#d2d2ca',
  },
  paper: {
    label: 'Warm Paper',
    isDark: false,
    previewBg: '#faf7f0',
    previewSurface: '#eae3d5',
    previewAccent: '#b46927',
    previewBorder: '#d8d1c3',
  },
  system: {
    label: 'OS 連動',
    isDark: true,
    previewBg: '#101215',
    previewSurface: '#f6f6f3',
    previewAccent: '#5e8ef7',
    previewBorder: '#8692a6',
  },
};

export const ACCENT_COLORS: Record<
  AccentColorId,
  { label: string; hex: string; mutedHex: string }
> = {
  cobalt: { label: 'Cobalt', hex: '#4B83F0', mutedHex: 'rgba(75, 131, 240, 0.14)' },
  amber: { label: 'Amber', hex: '#D99B26', mutedHex: 'rgba(217, 155, 38, 0.14)' },
  sage: { label: 'Sage', hex: '#4E9F72', mutedHex: 'rgba(78, 159, 114, 0.14)' },
  coral: { label: 'Coral', hex: '#D96B59', mutedHex: 'rgba(217, 107, 89, 0.14)' },
  slate: { label: 'Slate', hex: '#8692A6', mutedHex: 'rgba(134, 146, 166, 0.14)' },
  plum: { label: 'Plum', hex: '#9D73C9', mutedHex: 'rgba(157, 115, 201, 0.14)' },
};
