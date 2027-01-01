import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeId = 'obsidian' | 'glass' | 'violet' | 'oled' | 'vinyl' | 'light';
export type NavLayout = 'topbar' | 'sidebar' | 'rail' | 'hidden';
export type UiMode = 'simple' | 'advanced';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  description: string;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'obsidian',
    label: 'Obsidian Emerald',
    description: 'Classic Spotilike dark slate & emerald',
    previewBg: '#0B0E14',
    previewCard: '#131822',
    previewAccent: '#10b981',
  },
  {
    id: 'glass',
    label: 'Frosted Glass',
    description: 'Translucent blur cards over ambient mesh gradient',
    previewBg: '#0b1622',
    previewCard: 'rgba(20, 32, 48, 0.7)',
    previewAccent: '#34d399',
  },
  {
    id: 'violet',
    label: 'Midnight Violet',
    description: 'Deep synthwave indigo & neon violet glow',
    previewBg: '#0c0816',
    previewCard: '#161026',
    previewAccent: '#a855f7',
  },
  {
    id: 'oled',
    label: 'OLED Pure Black',
    description: 'True #000000 high-contrast dark mode',
    previewBg: '#000000',
    previewCard: '#0a0d12',
    previewAccent: '#10b981',
  },
  {
    id: 'vinyl',
    label: 'Warm Vinyl',
    description: 'Rich espresso studio tones & warm amber',
    previewBg: '#110d0a',
    previewCard: '#1c1611',
    previewAccent: '#f59e0b',
  },
  {
    id: 'light',
    label: 'Clean Light',
    description: 'Crisp daylight UI with high-contrast slate',
    previewBg: '#f3f6fb',
    previewCard: '#ffffff',
    previewAccent: '#059669',
  },
];

export const NAV_LAYOUT_OPTIONS: Array<{
  id: NavLayout;
  label: string;
  description: string;
}> = [
  { id: 'topbar', label: 'Top Bar', description: 'Classic horizontal navigation header' },
  { id: 'sidebar', label: 'Left Sidebar', description: 'Spotify-style vertical sidebar' },
  { id: 'rail', label: 'Icon Rail', description: 'Compact collapsed left icon bar' },
  { id: 'hidden', label: 'Zen (Auto-Hide)', description: 'Hide nav bar with floating menu toggle' },
];

const STORAGE_KEY = 'spotilike_appearance_v1';

interface AppearanceState {
  theme: ThemeId;
  navLayout: NavLayout;
  sidebarWidth: number;
  uiMode: UiMode;
}

interface ThemeContextValue extends AppearanceState {
  setTheme: (theme: ThemeId) => void;
  setNavLayout: (layout: NavLayout) => void;
  setSidebarWidth: (width: number) => void;
  setUiMode: (mode: UiMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'obsidian',
  navLayout: 'topbar',
  sidebarWidth: 240,
  uiMode: 'advanced',
  setTheme: () => {},
  setNavLayout: () => {},
  setSidebarWidth: () => {},
  setUiMode: () => {},
});

function clampSidebarWidth(w: number): number {
  return Math.min(360, Math.max(185, Math.round(w)));
}

function loadInitial(): AppearanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearanceState>;
      const validTheme = THEME_OPTIONS.some((t) => t.id === parsed.theme)
        ? (parsed.theme as ThemeId)
        : 'obsidian';
      const validLayout = NAV_LAYOUT_OPTIONS.some((l) => l.id === parsed.navLayout)
        ? (parsed.navLayout as NavLayout)
        : 'topbar';
      const validWidth =
        typeof parsed.sidebarWidth === 'number' && Number.isFinite(parsed.sidebarWidth)
          ? clampSidebarWidth(parsed.sidebarWidth)
          : 240;
      const validUiMode: UiMode =
        parsed.uiMode === 'simple' || parsed.uiMode === 'advanced' ? parsed.uiMode : 'advanced';
      return {
        theme: validTheme,
        navLayout: validLayout,
        sidebarWidth: validWidth,
        uiMode: validUiMode,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { theme: 'obsidian', navLayout: 'topbar', sidebarWidth: 240, uiMode: 'simple' };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppearanceState>(loadInitial);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  const setTheme = (theme: ThemeId) => setState((prev) => ({ ...prev, theme }));
  const setNavLayout = (navLayout: NavLayout) => setState((prev) => ({ ...prev, navLayout }));
  const setSidebarWidth = (width: number) =>
    setState((prev) => ({ ...prev, sidebarWidth: clampSidebarWidth(width) }));
  const setUiMode = (uiMode: UiMode) => setState((prev) => ({ ...prev, uiMode }));

  return (
    <ThemeContext.Provider
      value={{ ...state, setTheme, setNavLayout, setSidebarWidth, setUiMode }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
