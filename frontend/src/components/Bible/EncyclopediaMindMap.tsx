'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Compass,
  Layers,
  Network,
  Search,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import {
  getBibleCategories,
  getBibleStats,
  type BibleCategory,
  type BibleSection,
  type BibleStats,
} from '@/lib/api/bible';
import {
  ENCYCLOPEDIA_SECTIONS,
  type EncyclopediaSection,
} from '@/lib/bible/encyclopedia-sections';
import SectionExplorerModal from '@/components/Bible/SectionExplorerModal';
import BibleSearchModal from '@/components/Bible/BibleSearchModal';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';

export interface EncyclopediaMindMapProps {
  categories?: BibleCategory[];
  stats?: BibleStats | null;
  variant?: 'full' | 'home' | 'landing';
  defaultCollapsed?: boolean;
  onOpenReader?: () => void;
  onOpenSearch?: () => void;
  className?: string;
}

const ACCENT_STYLES: Record<string, { border: string; badge: string; dot: string; stroke: string }> = {
  gold: {
    border: 'hover:border-gold/70 data-[active=true]:border-gold',
    badge: 'bg-gold/15 text-gold border-gold/30',
    dot: 'bg-gold',
    stroke: '#c5a059',
  },
  rose: {
    border: 'hover:border-rose-400/70 data-[active=true]:border-rose-400',
    badge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    dot: 'bg-rose-400',
    stroke: '#fb7185',
  },
  sky: {
    border: 'hover:border-sky-400/70 data-[active=true]:border-sky-400',
    badge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    dot: 'bg-sky-400',
    stroke: '#38bdf8',
  },
  amber: {
    border: 'hover:border-amber-400/70 data-[active=true]:border-amber-400',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    dot: 'bg-amber-400',
    stroke: '#fbbf24',
  },
  violet: {
    border: 'hover:border-violet-400/70 data-[active=true]:border-violet-400',
    badge: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    dot: 'bg-violet-400',
    stroke: '#a78bfa',
  },
  emerald: {
    border: 'hover:border-emerald-400/70 data-[active=true]:border-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-400',
    stroke: '#34d399',
  },
  cyan: {
    border: 'hover:border-cyan-400/70 data-[active=true]:border-cyan-400',
    badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    dot: 'bg-cyan-400',
    stroke: '#22d3ee',
  },
  orange: {
    border: 'hover:border-orange-400/70 data-[active=true]:border-orange-400',
    badge: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    dot: 'bg-orange-400',
    stroke: '#fb923c',
  },
  yellow: {
    border: 'hover:border-yellow-400/70 data-[active=true]:border-yellow-400',
    badge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
    dot: 'bg-yellow-400',
    stroke: '#facc15',
  },
  indigo: {
    border: 'hover:border-indigo-400/70 data-[active=true]:border-indigo-400',
    badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    dot: 'bg-indigo-400',
    stroke: '#818cf8',
  },
  teal: {
    border: 'hover:border-teal-400/70 data-[active=true]:border-teal-400',
    badge: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    dot: 'bg-teal-400',
    stroke: '#2dd4bf',
  },
};

const RIGHT_BRANCHES = ENCYCLOPEDIA_SECTIONS.slice(0, 6);
const LEFT_BRANCHES = ENCYCLOPEDIA_SECTIONS.slice(6, 11);

export default function EncyclopediaMindMap({
  categories: categoriesProp,
  stats: statsProp,
  variant = 'full',
  defaultCollapsed = false,
  onOpenReader,
  onOpenSearch,
  className = '',
}: EncyclopediaMindMapProps) {
  const [loadedCategories, setLoadedCategories] = useState<BibleCategory[] | null>(null);
  const [loadedStats, setLoadedStats] = useState<BibleStats | null>(null);
  const [activeId, setActiveId] = useState<string>('scripture');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);
  const [explorerCode, setExplorerCode] = useState<string | null>(null);
  const [internalSearchOpen, setInternalSearchOpen] = useState<boolean>(false);
  const [previewArticleId, setPreviewArticleId] = useState<number | null>(null);

  useEffect(() => {
    if (categoriesProp && statsProp) return;
    let cancelled = false;
    Promise.all([
      categoriesProp ? Promise.resolve(categoriesProp) : getBibleCategories(),
      statsProp ? Promise.resolve(statsProp) : getBibleStats(),
    ])
      .then(([cats, st]) => {
        if (cancelled) return;
        if (!categoriesProp) setLoadedCategories(cats);
        if (!statsProp) setLoadedStats(st);
      })
      .catch(() => {
        // Static metadata remains interactive even if dataset metadata fetch fails.
      });
    return () => {
      cancelled = true;
    };
  }, [categoriesProp, statsProp]);

  const categories = useMemo(
    () => categoriesProp ?? loadedCategories ?? [],
    [categoriesProp, loadedCategories]
  );
  const stats = statsProp ?? loadedStats ?? null;

  const sectionByCode = useMemo(() => {
    const map = new Map<string, BibleSection>();
    for (const cat of categories) {
      for (const sec of cat.sections ?? []) {
        map.set(sec.code, sec);
      }
    }
    return map;
  }, [categories]);

  const groupSummaries = useMemo(() => {
    const out = new Map<string, { sections: BibleSection[]; docCount: number }>();
    for (const group of ENCYCLOPEDIA_SECTIONS) {
      const secs = group.sectionCodes
        .map((code) => sectionByCode.get(code))
        .filter((s): s is BibleSection => Boolean(s));
      const docCount = secs.reduce((sum, s) => sum + (s.doc_count || 0), 0);
      out.set(group.id, { sections: secs, docCount });
    }
    return out;
  }, [sectionByCode]);

  const totalArticles = useMemo(() => {
    if (stats?.total_articles) return stats.total_articles;
    let sum = 0;
    groupSummaries.forEach((v) => {
      sum += v.docCount;
    });
    return sum || 47890;
  }, [stats, groupSummaries]);

  const highlightedId = hoveredId ?? activeId;
  const activeGroup: EncyclopediaSection =
    ENCYCLOPEDIA_SECTIONS.find((g) => g.id === activeId) ?? ENCYCLOPEDIA_SECTIONS[0];
  const activeSummary = groupSummaries.get(activeGroup.id) ?? { sections: [], docCount: 0 };
  const activeStyle = ACCENT_STYLES[activeGroup.accent] ?? ACCENT_STYLES.gold;

  const svgHeight = 540;
  const centerY = svgHeight / 2;

  const renderNodeCard = (group: EncyclopediaSection, compact = false) => {
    const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
    const summary = groupSummaries.get(group.id) ?? { sections: [], docCount: 0 };
    const isActive = activeId === group.id;
    const isHighlighted = highlightedId === group.id;

    return (
      <div
        key={group.id}
        data-mindmap-node={group.id}
        data-active={isActive ? 'true' : 'false'}
        onMouseEnter={() => setHoveredId(group.id)}
        onMouseLeave={() => setHoveredId(null)}
        className={`group relative rounded-2xl border bg-nav/95 transition-all duration-200 ${style.border} ${
          isActive
            ? 'shadow-lg shadow-gold/15 ring-1 ring-gold/40 bg-card'
            : isHighlighted
            ? 'border-gold/50 shadow-md'
            : 'border-line hover:bg-card'
        }`}
      >
        <div className={`flex items-center justify-between gap-2 ${compact ? 'p-2.5' : 'px-3 py-2.5'}`}>
          <button
            type="button"
            aria-pressed={isActive}
            onClick={() => setActiveId(group.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded-xl"
          >
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-canvas text-lg shadow-sm ${style.badge}`}
            >
              {group.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-black text-gold">{group.number}</span>
                <span className="truncate text-xs font-black text-content group-hover:text-gold transition-colors">
                  {group.title}
                </span>
              </span>
              <span className="mt-0.5 block text-[10px] text-content-muted">
                {summary.docCount > 0
                  ? `${summary.docCount.toLocaleString('ar-EG')} وثيقة • ${group.sectionCodes.length} فرع`
                  : `${group.sectionCodes.length} فروع`}
              </span>
            </span>
          </button>

          <Link
            href={`/bible/section/${group.id}`}
            aria-label={`افتح قسم ${group.title}`}
            title={`فتح ${group.title}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-gold transition-all hover:bg-gold hover:text-brand-on hover:border-gold"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="الخريطة الذهنية لأقسام الموسوعة الأحد عشر"
      data-testid="encyclopedia-mindmap"
      dir="rtl"
      className={`relative overflow-hidden rounded-3xl border-2 border-gold/35 bg-gradient-to-br from-nav via-canvas to-nav shadow-2xl ${className}`}
    >
      {/* Top golden accent hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-gold to-transparent" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-96 -translate-x-1/2 rounded-full bg-gold/10 blur-3xl" />

      {/* Section Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gold/40 bg-gold/15 text-gold shadow-sm">
            <Network className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-content">
                الخريطة الذهنية للموسوعة
              </h2>
              <span className="rounded-full border border-gold/35 bg-gold/10 px-2.5 py-0.5 text-[11px] font-black text-gold">
                11 قسماً رئيسياً
              </span>
            </div>
            <p className="text-xs text-content-muted mt-0.5">
              استكشف أقسام الموسوعة الـ 11 وتفريعاتها مباشرة داخل الموقع ({totalArticles.toLocaleString('ar-EG')} وثيقة منسّقة)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {variant !== 'full' && (
            <Link
              href="/bible"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3.5 text-xs font-bold text-gold transition-all hover:bg-gold hover:text-brand-on"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>دخول الموسوعة الكاملة</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => (onOpenSearch ? onOpenSearch() : setInternalSearchOpen(true))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 text-xs font-bold text-content transition-colors hover:border-gold/50 hover:text-gold"
          >
            <Search className="h-4 w-4 text-gold" aria-hidden="true" />
            <span>بحث</span>
          </button>
          {onOpenReader && (
            <button
              type="button"
              onClick={onOpenReader}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gold px-3.5 text-xs font-black text-brand-on transition-all hover:bg-warning"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>قارئ الكتاب</span>
            </button>
          )}
          {variant === 'home' && (
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((c) => !c)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary transition-colors hover:border-gold/50 hover:text-gold"
            >
              {collapsed ? (
                <>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  <span>عرض الخريطة</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  <span>إخفاء</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mind Map Canvas */}
      {!collapsed && (
        <div className="relative z-10 p-4 sm:p-6 space-y-5">
          {/* Desktop / Tablet Radial Mind Map with SVG Bezier Connectors */}
          <div className="relative hidden md:block min-h-[540px]">
            {/* Connector curves layer (SVG always uses LTR coordinate space: 0=left, 1000=right) */}
            <svg
              aria-hidden="true"
              data-testid="mindmap-connectors"
              viewBox={`0 0 1000 ${svgHeight}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {/* Right side (RTL column 1): branches 01..06 */}
              {RIGHT_BRANCHES.map((group, idx) => {
                const targetY = ((idx + 0.5) / RIGHT_BRANCHES.length) * svgHeight;
                const isActive = highlightedId === group.id;
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                const d = `M 500 ${centerY} C 595 ${centerY}, 590 ${targetY}, 682 ${targetY}`;
                return (
                  <g key={`r-${group.id}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isActive ? style.stroke : 'var(--border-card)'}
                      strokeWidth={isActive ? 3 : 1.75}
                      strokeOpacity={isActive ? 0.95 : 0.7}
                      className="transition-all duration-200"
                    />
                    <circle
                      cx={682}
                      cy={targetY}
                      r={isActive ? 5 : 3.2}
                      fill={isActive ? style.stroke : 'var(--text-muted)'}
                    />
                  </g>
                );
              })}

              {/* Left side (RTL column 3): branches 07..11 */}
              {LEFT_BRANCHES.map((group, idx) => {
                const targetY = ((idx + 0.5) / LEFT_BRANCHES.length) * svgHeight;
                const isActive = highlightedId === group.id;
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                const d = `M 500 ${centerY} C 405 ${centerY}, 410 ${targetY}, 318 ${targetY}`;
                return (
                  <g key={`l-${group.id}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isActive ? style.stroke : 'var(--border-card)'}
                      strokeWidth={isActive ? 3 : 1.75}
                      strokeOpacity={isActive ? 0.95 : 0.7}
                      className="transition-all duration-200"
                    />
                    <circle
                      cx={318}
                      cy={targetY}
                      r={isActive ? 5 : 3.2}
                      fill={isActive ? style.stroke : 'var(--text-muted)'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* 3-Column RTL Grid: Right 6 | Center Hub | Left 5 */}
            <div className="relative z-10 grid min-h-[540px] grid-cols-[minmax(0,32%)_minmax(0,36%)_minmax(0,32%)] items-stretch gap-0">
              {/* Right Column: 01..06 */}
              <div className="flex flex-col justify-around gap-2.5 pl-2">
                {RIGHT_BRANCHES.map((g) => renderNodeCard(g))}
              </div>

              {/* Center Hub */}
              <div className="flex items-center justify-center px-6">
                <div className="relative w-full max-w-[240px] rounded-full aspect-square border-2 border-gold/60 bg-gradient-to-b from-card via-nav to-canvas p-5 text-center shadow-2xl shadow-gold/15 flex flex-col items-center justify-center gap-2">
                  <div className="pointer-events-none absolute inset-2 rounded-full border border-dashed border-gold/30" />
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gold/15 border border-gold/40 text-gold shadow-inner">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-black text-content leading-snug">
                    موسوعة
                    <br />
                    مدرسة الكاروز
                  </h3>
                  <div className="rounded-full bg-gold/15 border border-gold/35 px-3 py-0.5 text-[11px] font-black text-gold">
                    11 قسماً معتمداً
                  </div>
                  <p className="text-[11px] font-mono font-bold text-content-secondary">
                    {totalArticles.toLocaleString('ar-EG')} مقالة
                  </p>
                </div>
              </div>

              {/* Left Column: 07..11 */}
              <div className="flex flex-col justify-around gap-2.5 pr-2">
                {LEFT_BRANCHES.map((g) => renderNodeCard(g))}
              </div>
            </div>
          </div>

          {/* Mobile Vertical Tree Spine (< md) */}
          <div className="md:hidden space-y-3">
            <div className="rounded-2xl border-2 border-gold/50 bg-gradient-to-l from-gold/15 via-card to-nav p-4 text-center shadow-md">
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-gold/10 px-3 py-0.5 text-[11px] font-black text-gold mb-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>موسوعة مدرسة الكاروز</span>
              </div>
              <p className="text-xs font-bold text-content">
                11 قسماً رئيسياً • {totalArticles.toLocaleString('ar-EG')} مقالة منسّقة داخل الموقع
              </p>
            </div>

            <div className="relative pr-5 space-y-2.5">
              {/* Vertical spine */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1 bottom-1 w-0.5 rounded-full bg-gradient-to-b from-gold via-line to-gold/40"
              />
              {ENCYCLOPEDIA_SECTIONS.map((group) => {
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                return (
                  <div key={`m-${group.id}`} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -right-[14px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full ring-2 ring-canvas ${style.dot}`}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -right-[10px] top-1/2 h-0.5 w-2.5 -translate-y-1/2 bg-line"
                    />
                    {renderNodeCard(group, true)}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Branch Sub-Sections Expansion Drawer */}
          <div
            data-testid="mindmap-active-drawer"
            className="rounded-2xl border border-gold/35 bg-card/90 p-4 sm:p-5 shadow-lg space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/70 pb-3">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border text-2xl ${activeStyle.badge}`}
                >
                  {activeGroup.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black text-gold">{activeGroup.number}</span>
                    <h3 className="text-base font-black text-content">{activeGroup.title}</h3>
                    {activeSummary.docCount > 0 && (
                      <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-bold text-content-secondary">
                        {activeSummary.docCount.toLocaleString('ar-EG')} وثيقة
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-content-muted mt-1 leading-relaxed">
                    {activeGroup.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeGroup.route && (
                  <Link
                    href={activeGroup.route}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3.5 text-xs font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                  >
                    <span>الانتقال إلى الماراثون</span>
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setExplorerCode(activeGroup.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/50 bg-nav px-3.5 text-xs font-bold text-gold transition-colors hover:bg-gold/15"
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  <span>استكشاف في نافذة منبثقة</span>
                </button>
                <Link
                  href={`/bible/section/${activeGroup.id}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gold px-4 text-xs font-black text-brand-on transition-all hover:bg-warning shadow-sm"
                >
                  <span>استعراض القسم الكامل</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Connected Sub-Branch Chips */}
            <div className="flex flex-wrap gap-2">
              {activeSummary.sections.length > 0
                ? activeSummary.sections.map((sec) => (
                    <div
                      key={sec.code}
                      className="inline-flex items-center overflow-hidden rounded-xl border border-line bg-canvas transition-colors hover:border-gold/60"
                    >
                      <Link
                        href={`/bible/section/${sec.code}`}
                        className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold text-content transition-colors hover:bg-nav hover:text-gold"
                      >
                        <span aria-hidden="true">{sec.icon || '📄'}</span>
                        <span>{sec.title}</span>
                        <span className="rounded-md bg-nav px-1.5 py-0.5 font-mono text-[10px] text-content-muted">
                          {sec.doc_count.toLocaleString('ar-EG')}
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExplorerCode(sec.code)}
                        aria-label={`معاينة منبثقة لفرع ${sec.title}`}
                        title="فتح في نافذة منبثقة"
                        className="flex min-h-[36px] items-center justify-center border-r border-line bg-nav/70 px-2.5 text-gold transition-colors hover:bg-gold hover:text-brand-on"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                : activeGroup.sectionCodes.map((code) => (
                    <div
                      key={code}
                      className="inline-flex items-center overflow-hidden rounded-xl border border-line bg-canvas"
                    >
                      <Link
                        href={`/bible/section/${code}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-content-secondary transition-colors hover:text-gold"
                      >
                        <span className={`h-2 w-2 rounded-full ${activeStyle.dot}`} aria-hidden="true" />
                        <span>فتح الفرع</span>
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExplorerCode(code)}
                        aria-label={`معاينة منبثقة للفرع ${code}`}
                        title="فتح في نافذة منبثقة"
                        className="flex min-h-[36px] items-center justify-center border-r border-line bg-nav/70 px-2.5 text-gold transition-colors hover:bg-gold hover:text-brand-on"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      )}

      <SectionExplorerModal
        isOpen={Boolean(explorerCode)}
        initialCode={explorerCode}
        onClose={() => setExplorerCode(null)}
      />

      {!onOpenSearch && (
        <>
          <BibleSearchModal
            isOpen={internalSearchOpen}
            onClose={() => setInternalSearchOpen(false)}
            onSelectArticle={(id) => {
              setInternalSearchOpen(false);
              setPreviewArticleId(id);
            }}
          />
          <ArticleQuickModal
            articleId={previewArticleId}
            isOpen={previewArticleId !== null}
            onClose={() => setPreviewArticleId(null)}
          />
        </>
      )}
    </section>
  );
}
