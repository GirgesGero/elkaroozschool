'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  useBibleReadingPreferences,
  FONT_FAMILY_MAP,
  BIBLE_READING_THEME_OPTIONS,
  type BibleFontFamily,
  type BibleLineHeight,
} from '@/lib/bible/reading-preferences';
import { Type, Minus, Plus, RotateCcw, Sliders, X } from 'lucide-react';

interface Props {
  className?: string;
  variant?: 'floating' | 'inline' | 'compact';
}

export default function BibleReadingToolbar({ className = '' }: Props) {
  const {
    preferences,
    setFontSize,
    increaseFontSize,
    decreaseFontSize,
    setFontFamily,
    setLineHeight,
    setReadingTheme,
    resetDefaults,
  } = useBibleReadingPreferences();

  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const fontKeys: BibleFontFamily[] = ['cairo', 'tajawal', 'naskh', 'amiri'];

  const lineHeightOptions: { value: BibleLineHeight; label: string }[] = [
    { value: 1.6, label: 'مضغوط' },
    { value: 1.9, label: 'عادي' },
    { value: 2.2, label: 'مريح' },
    { value: 2.5, label: 'واسع' },
  ];

  return (
    <div className={`relative select-none text-right ${className}`} dir="rtl">
      <div className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-nav/90 p-1 shadow-elevated backdrop-blur-md">
        <button
          type="button"
          onClick={decreaseFontSize}
          disabled={preferences.fontSize <= 14}
          title="تصغير خط الموسوعة (A-)"
          aria-label="تصغير الخط"
          className="flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-xl border border-line/60 bg-canvas text-xs font-bold text-content-secondary transition-all hover:bg-card-hover hover:text-content active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="text-[11px] font-black">A-</span>
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title="إعدادات حجم ونوع خط الموسوعة"
          aria-label="خيارات الخط والقراءة"
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas/80 px-3 py-1 text-xs font-bold text-gold transition-all hover:border-gold/40 hover:bg-gold/10"
        >
          <Type className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-mono">{preferences.fontSize}px</span>
        </button>

        <button
          type="button"
          onClick={increaseFontSize}
          disabled={preferences.fontSize >= 34}
          title="تكبير خط الموسوعة (A+)"
          aria-label="تكبير الخط"
          className="flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-xl border border-line/60 bg-canvas text-xs font-bold text-content-secondary transition-all hover:bg-card-hover hover:text-content active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="text-[11px] font-black">A+</span>
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title="تخصيص كامل للقراءة والخط"
          aria-expanded={isOpen}
          className={`flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-xl border transition-all ${
            isOpen
              ? 'border-gold bg-gold text-brand-on shadow-gold'
              : 'border-line/60 bg-canvas text-content-secondary hover:bg-card-hover hover:text-gold'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {isOpen && (
        <div
          ref={panelRef}
          className="bible-drawer-animate fixed inset-x-3 top-20 z-50 max-h-[75dvh] overflow-y-auto rounded-3xl border-2 border-gold/40 bg-nav/95 p-5 text-content shadow-overlay backdrop-blur-xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-96 sm:max-h-none"
        >
          <div className="mb-4 flex items-center justify-between border-b border-line/80 pb-3">
            <div className="flex items-center gap-2">
              <span className="rounded-xl border border-gold/30 bg-gold/15 p-1.5 text-gold">
                <Type className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h4 className="text-sm font-bold leading-tight text-content">تخصيص قراءة الموسوعة</h4>
                <p className="text-[10px] text-content-muted">تحكم فوري بحجم ونوع الخط وألوان القراءة</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="إغلاق إعدادات الخط"
              className="rounded-lg p-1.5 text-content-muted transition-colors hover:bg-canvas hover:text-content"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4">
            {/* 1. Font Size Slider */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="text-content-secondary">حجم الخط:</span>
                <span className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-gold">
                  {preferences.fontSize} بكسل
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={decreaseFontSize}
                  disabled={preferences.fontSize <= 14}
                  aria-label="تصغير حجم الخط"
                  className="rounded-lg border border-line bg-canvas p-1.5 text-content-secondary hover:text-content disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <input
                  type="range"
                  min="14"
                  max="34"
                  step="1"
                  aria-label="شريط حجم الخط"
                  value={preferences.fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer rounded-lg bg-canvas accent-gold"
                />
                <button
                  type="button"
                  onClick={increaseFontSize}
                  disabled={preferences.fontSize >= 34}
                  aria-label="تكبير حجم الخط"
                  className="rounded-lg border border-line bg-canvas p-1.5 text-content-secondary hover:text-content disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 2. Font Family Selector (4 Crisp Arabic Fonts) */}
            <div>
              <span className="mb-2 block text-xs font-bold text-content-secondary">نوع الخط العربي:</span>
              <div className="grid grid-cols-2 gap-2">
                {fontKeys.map((fontId) => {
                  const meta = FONT_FAMILY_MAP[fontId];
                  const isSelected = preferences.fontFamily === fontId;
                  return (
                    <button
                      key={fontId}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setFontFamily(fontId)}
                      className={`rounded-xl border p-2.5 text-center transition-all ${
                        isSelected
                          ? 'border-gold bg-gold/20 font-bold text-gold shadow-sm'
                          : 'border-line bg-canvas/70 text-content-secondary hover:border-gold/40 hover:text-content'
                      }`}
                    >
                      <span className="block text-xs">{meta.name}</span>
                      <span
                        className="mt-0.5 block truncate text-[11px] text-content-muted"
                        style={{ fontFamily: meta.css }}
                      >
                        {meta.preview}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Line Spacing */}
            <div>
              <span className="mb-2 block text-xs font-bold text-content-secondary">تباعد الأسطر:</span>
              <div className="grid grid-cols-4 gap-1.5">
                {lineHeightOptions.map((opt) => {
                  const isSelected = preferences.lineHeight === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setLineHeight(opt.value)}
                      className={`rounded-lg border px-2 py-1.5 text-center text-xs transition-all ${
                        isSelected
                          ? 'border-gold bg-gold font-bold text-brand-on'
                          : 'border-line bg-canvas/70 text-content-secondary hover:text-content'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Reading Theme Swatches */}
            <div>
              <span className="mb-2 block text-xs font-bold text-content-secondary">لون القراءة المريح:</span>
              <div className="flex flex-wrap gap-1.5">
                {BIBLE_READING_THEME_OPTIONS.map((theme) => {
                  const isSelected = preferences.readingTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setReadingTheme(theme.id)}
                      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] transition-all ${
                        isSelected
                          ? 'border-gold bg-gold/15 font-bold text-gold'
                          : 'border-line bg-canvas/70 text-content-secondary hover:text-content'
                      }`}
                    >
                      <span className={`h-3.5 w-3.5 rounded-full border ${theme.swatchClass}`} />
                      <span>{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Preview */}
            <div className="rounded-2xl border border-line bg-canvas p-3.5">
              <span className="mb-1 block text-[10px] text-content-muted">معاينة حية للنص:</span>
              <p
                style={{
                  fontSize: `${preferences.fontSize}px`,
                  lineHeight: preferences.lineHeight,
                  fontFamily: FONT_FAMILY_MAP[preferences.fontFamily].css,
                }}
                className="text-justify text-content"
              >
                «كُلُّ الْكِتَابِ هُوَ مُوحىً بِهِ مِنَ اللهِ، وَنَافِعٌ لِلتَّعْلِيمِ وَالتَّوْبِيخِ، لِلتَّقْوِيمِ وَالتَّأْدِيبِ الَّذِي فِي الْبِرِّ»
              </p>
            </div>

            <div className="flex items-center justify-between border-t border-line/60 pt-2">
              <button
                type="button"
                onClick={resetDefaults}
                className="flex items-center gap-1.5 text-xs text-content-muted transition-colors hover:text-gold"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>إعادة ضبط للافتراضي</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl bg-gold px-4 py-1.5 text-xs font-bold text-brand-on transition-colors hover:bg-warning"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
