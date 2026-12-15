export type ThemeMode = 'dark' | 'light';

export type ThemeId =
  | 'original'
  | 'midnight-cobalt'
  | 'obsidian-gold'
  | 'emerald-forge'
  | 'violet-eclipse'
  | 'amber-ember'
  | 'alabaster-crimson'
  | 'nordic-sky'
  | 'sage-garden'
  | 'warm-sand'
  | 'lavender-cloud';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  mode: ThemeMode;
  group: 'original' | 'dark' | 'light';
  bgSwatch: string;
  surfaceSwatch: string;
  accentSwatch: string;
  themeColor: string;
}

export const THEME_STORAGE_KEY = 'gladiator_lift_theme_v1';
export const DEFAULT_THEME_ID: ThemeId = 'original';

export const THEMES: ThemeOption[] = [
  // Original
  {
    id: 'original',
    name: 'Gladiator Steel',
    mode: 'dark',
    group: 'original',
    bgSwatch: '#0e0f12',
    surfaceSwatch: '#16181d',
    accentSwatch: '#d92638',
    themeColor: '#0e0f12',
  },

  // 5 Dark Mode Themes
  {
    id: 'midnight-cobalt',
    name: 'Midnight Cobalt',
    mode: 'dark',
    group: 'dark',
    bgSwatch: '#0b101b',
    surfaceSwatch: '#131b2c',
    accentSwatch: '#3b82f6',
    themeColor: '#0b101b',
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    mode: 'dark',
    group: 'dark',
    bgSwatch: '#0b0a09',
    surfaceSwatch: '#171512',
    accentSwatch: '#d99b26',
    themeColor: '#0b0a09',
  },
  {
    id: 'emerald-forge',
    name: 'Emerald Forge',
    mode: 'dark',
    group: 'dark',
    bgSwatch: '#0a120f',
    surfaceSwatch: '#121f1a',
    accentSwatch: '#10b981',
    themeColor: '#0a120f',
  },
  {
    id: 'violet-eclipse',
    name: 'Violet Eclipse',
    mode: 'dark',
    group: 'dark',
    bgSwatch: '#100d18',
    surfaceSwatch: '#1a1528',
    accentSwatch: '#a855f7',
    themeColor: '#100d18',
  },
  {
    id: 'amber-ember',
    name: 'Amber Ember',
    mode: 'dark',
    group: 'dark',
    bgSwatch: '#120e0b',
    surfaceSwatch: '#1d1712',
    accentSwatch: '#f97316',
    themeColor: '#120e0b',
  },

  // 5 Light Mode Themes
  {
    id: 'alabaster-crimson',
    name: 'Alabaster Light',
    mode: 'light',
    group: 'light',
    bgSwatch: '#f4f5f7',
    surfaceSwatch: '#ffffff',
    accentSwatch: '#c81e30',
    themeColor: '#f4f5f7',
  },
  {
    id: 'nordic-sky',
    name: 'Nordic Sky',
    mode: 'light',
    group: 'light',
    bgSwatch: '#f0f5fb',
    surfaceSwatch: '#ffffff',
    accentSwatch: '#1d4ed8',
    themeColor: '#f0f5fb',
  },
  {
    id: 'sage-garden',
    name: 'Sage Botanical',
    mode: 'light',
    group: 'light',
    bgSwatch: '#f1f6f2',
    surfaceSwatch: '#ffffff',
    accentSwatch: '#15803d',
    themeColor: '#f1f6f2',
  },
  {
    id: 'warm-sand',
    name: 'Warm Linen',
    mode: 'light',
    group: 'light',
    bgSwatch: '#f9f5ee',
    surfaceSwatch: '#fffdf9',
    accentSwatch: '#c2410c',
    themeColor: '#f9f5ee',
  },
  {
    id: 'lavender-cloud',
    name: 'Lavender Mist',
    mode: 'light',
    group: 'light',
    bgSwatch: '#f6f3fb',
    surfaceSwatch: '#ffffff',
    accentSwatch: '#7c3aed',
    themeColor: '#f6f3fb',
  },
];

export function getThemeById(id: string | null | undefined): ThemeOption {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function loadSavedThemeId(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return getThemeById(raw).id;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function saveThemeId(id: ThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function applyThemeToDocument(id: ThemeId): void {
  const theme = getThemeById(id);
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.setAttribute('data-theme-mode', theme.mode);
  root.style.colorScheme = theme.mode;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.themeColor);
  }
}
