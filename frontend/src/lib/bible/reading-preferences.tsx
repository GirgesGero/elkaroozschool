'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type BibleFontSize = number;
export type BibleFontFamily = 'cairo' | 'tajawal' | 'naskh' | 'amiri';
export type BibleLineHeight = 1.6 | 1.9 | 2.2 | 2.5;
export type BibleReadingTheme = 'default' | 'luxury-dark' | 'amber-night' | 'sepia' | 'paper';

export interface BibleReadingPreferences {
  fontSize: BibleFontSize;
  fontFamily: BibleFontFamily;
  lineHeight: BibleLineHeight;
  readingTheme: BibleReadingTheme;
}

interface BibleReadingContextType {
  hasProvider: boolean;
  preferences: BibleReadingPreferences;
  setFontSize: (size: BibleFontSize) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  setFontFamily: (font: BibleFontFamily) => void;
  setLineHeight: (height: BibleLineHeight) => void;
  setReadingTheme: (theme: BibleReadingTheme) => void;
  resetDefaults: () => void;
}

const DEFAULT_PREFERENCES: BibleReadingPreferences = {
  fontSize: 21,
  fontFamily: 'cairo',
  lineHeight: 2.2,
  readingTheme: 'default',
};

const STORAGE_KEY = 'elkarooz_bible_reading_prefs';

const ALLOWED_FONTS: readonly BibleFontFamily[] = ['cairo', 'tajawal', 'naskh', 'amiri'];
const ALLOWED_THEMES: readonly BibleReadingTheme[] = [
  'default',
  'luxury-dark',
  'amber-night',
  'sepia',
  'paper',
];
const ALLOWED_LINE_HEIGHTS: readonly BibleLineHeight[] = [1.6, 1.9, 2.2, 2.5];

export const BIBLE_READING_THEME_OPTIONS: Array<{
  id: BibleReadingTheme;
  label: string;
  swatchClass: string;
}> = [
  { id: 'default', label: 'الافتراضي', swatchClass: 'bible-swatch-default' },
  { id: 'luxury-dark', label: 'كحلي ملكي', swatchClass: 'bible-swatch-luxury-dark' },
  { id: 'amber-night', label: 'ليلي دافئ', swatchClass: 'bible-swatch-amber-night' },
  { id: 'sepia', label: 'ورقي دافئ', swatchClass: 'bible-swatch-sepia' },
  { id: 'paper', label: 'نهاري نقي', swatchClass: 'bible-swatch-paper' },
];

export const FONT_FAMILY_MAP: Record<
  BibleFontFamily,
  { name: string; shortName: string; preview: string; css: string }
> = {
  cairo: {
    name: 'قاهري واضح',
    shortName: 'قاهري',
    preview: 'سِرَاجٌ لِرِجْلِي كَلاَمُكَ',
    css: "var(--font-cairo), 'Tajawal', system-ui, sans-serif",
  },
  tajawal: {
    name: 'تجوال عصري',
    shortName: 'تجوال',
    preview: 'النُّورُ يُضِيءُ فِي الظُّلْمَةِ',
    css: "'Tajawal', var(--font-cairo), system-ui, sans-serif",
  },
  naskh: {
    name: 'نسخ كتابي',
    shortName: 'نسخ',
    preview: 'بِسْمِ الآبِ وَالاِبْنِ',
    css: "'Noto Naskh Arabic', var(--font-cairo), serif",
  },
  amiri: {
    name: 'أميري تراثي',
    shortName: 'أميري',
    preview: 'فِي الْبَدْءِ كَانَ الْكَلِمَةُ',
    css: "'Amiri', 'Noto Naskh Arabic', serif",
  },
};

const BibleReadingContext = createContext<BibleReadingContextType>({
  hasProvider: false,
  preferences: DEFAULT_PREFERENCES,
  setFontSize: () => {},
  increaseFontSize: () => {},
  decreaseFontSize: () => {},
  setFontFamily: () => {},
  setLineHeight: () => {},
  setReadingTheme: () => {},
  resetDefaults: () => {},
});

const BODY_THEME_CLASSES = [
  'bible-theme-luxury-dark',
  'bible-theme-amber-night',
  'bible-theme-sepia',
  'bible-theme-paper',
];

export function BibleReadingPreferencesProvider({
  children,
  applyBodyTheme = true,
}: {
  children: React.ReactNode;
  applyBodyTheme?: boolean;
}) {
  const [preferences, setPreferences] = useState<BibleReadingPreferences>(DEFAULT_PREFERENCES);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load and validate saved preferences from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<BibleReadingPreferences>;
        const fontSize =
          typeof parsed.fontSize === 'number' && !Number.isNaN(parsed.fontSize)
            ? Math.min(34, Math.max(14, Math.round(parsed.fontSize)))
            : DEFAULT_PREFERENCES.fontSize;
        const fontFamily = ALLOWED_FONTS.includes(parsed.fontFamily as BibleFontFamily)
          ? (parsed.fontFamily as BibleFontFamily)
          : DEFAULT_PREFERENCES.fontFamily;
        const readingTheme = ALLOWED_THEMES.includes(parsed.readingTheme as BibleReadingTheme)
          ? (parsed.readingTheme as BibleReadingTheme)
          : DEFAULT_PREFERENCES.readingTheme;
        const lineHeight = ALLOWED_LINE_HEIGHTS.includes(parsed.lineHeight as BibleLineHeight)
          ? (parsed.lineHeight as BibleLineHeight)
          : DEFAULT_PREFERENCES.lineHeight;

        setPreferences({
          fontSize,
          fontFamily,
          readingTheme,
          lineHeight,
        });
      }
    } catch {
      // ignore JSON parse / localStorage errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore quota errors
    }
  }, [preferences, isHydrated]);

  // Apply CSS variables to document root for the encyclopedia reader
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const fontCss = FONT_FAMILY_MAP[preferences.fontFamily]?.css || FONT_FAMILY_MAP.cairo.css;

    root.style.setProperty('--bible-font-size', `${preferences.fontSize}px`);
    root.style.setProperty('--bible-font-size-sm', `${Math.max(13, preferences.fontSize * 0.75)}px`);
    root.style.setProperty('--bible-font-size-base', `${preferences.fontSize}px`);
    root.style.setProperty('--bible-font-size-lg', `${preferences.fontSize * 1.2}px`);
    root.style.setProperty('--bible-font-size-xl', `${preferences.fontSize * 1.45}px`);
    root.style.setProperty('--bible-font-size-2xl', `${preferences.fontSize * 1.75}px`);
    root.style.setProperty('--bible-line-height', `${preferences.lineHeight}`);
    root.style.setProperty('--bible-font-family', fontCss);

    if (applyBodyTheme) {
      const body = document.body;
      body.classList.remove(...BODY_THEME_CLASSES);
      if (preferences.readingTheme !== 'default') {
        body.classList.add(`bible-theme-${preferences.readingTheme}`);
      }
      return () => {
        body.classList.remove(...BODY_THEME_CLASSES);
      };
    }
  }, [preferences, applyBodyTheme]);

  const setFontSize = useCallback((size: BibleFontSize) => {
    const clamped = Math.min(34, Math.max(14, size));
    setPreferences((prev) => ({ ...prev, fontSize: clamped }));
  }, []);

  const increaseFontSize = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      fontSize: Math.min(34, prev.fontSize + 2),
    }));
  }, []);

  const decreaseFontSize = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      fontSize: Math.max(14, prev.fontSize - 2),
    }));
  }, []);

  const setFontFamily = useCallback((fontFamily: BibleFontFamily) => {
    setPreferences((prev) => ({ ...prev, fontFamily }));
  }, []);

  const setLineHeight = useCallback((lineHeight: BibleLineHeight) => {
    setPreferences((prev) => ({ ...prev, lineHeight }));
  }, []);

  const setReadingTheme = useCallback((readingTheme: BibleReadingTheme) => {
    setPreferences((prev) => ({ ...prev, readingTheme }));
  }, []);

  const resetDefaults = useCallback(() => {
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  return (
    <BibleReadingContext.Provider
      value={{
        hasProvider: true,
        preferences,
        setFontSize,
        increaseFontSize,
        decreaseFontSize,
        setFontFamily,
        setLineHeight,
        setReadingTheme,
        resetDefaults,
      }}
    >
      {children}
    </BibleReadingContext.Provider>
  );
}

export function EnsureBibleReadingPreferences({ children }: { children: React.ReactNode }) {
  const { hasProvider } = useBibleReadingPreferences();
  if (hasProvider) {
    return <>{children}</>;
  }
  return (
    <BibleReadingPreferencesProvider applyBodyTheme={false}>
      {children}
    </BibleReadingPreferencesProvider>
  );
}

export function useBibleReadingPreferences() {
  const context = useContext(BibleReadingContext);
  if (!context) {
    throw new Error('useBibleReadingPreferences must be used within a BibleReadingPreferencesProvider');
  }
  return context;
}
