'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Compass,
  Layers,
  Loader2,
  Network,
  Search,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import {
  getBibleCategories,
  getBibleSectionArticles,
  getBibleStats,
  type BibleCategory,
  type BibleSection,
  type BibleSectionArticleSummary,
  type BibleStats,
} from '@/lib/api/bible';
import {
  ENCYCLOPEDIA_SECTIONS,
  type EncyclopediaSection,
} from '@/lib/bible/encyclopedia-sections';
import { useBibleLibrary } from '@/lib/bible/bookmarks-storage';
import SectionExplorerModal from '@/components/Bible/SectionExplorerModal';
import BibleSearchModal from '@/components/Bible/BibleSearchModal';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';
import EncyclopediaArticleCard from '@/components/Bible/EncyclopediaArticleCard';

export interface EncyclopediaMindMapProps {
  categories?: BibleCategory[];
  stats?: BibleStats | null;
  variant?: 'full' | 'home' | 'landing';
  defaultCollapsed?: boolean;
  onOpenReader?: () => void;
  onOpenSearch?: () => void;
  className?: string;
}

const ACCENT_STYLES: Record<
  string,
  { border: string; badge: string; dot: string; strokeClass: string; fillClass: string }
> = {
  gold: {
    border: 'hover:border-gold/75 data-[active=true]:border-gold',
    badge: 'bg-gold/15 text-gold border-gold/35',
    dot: 'bg-gold',
    strokeClass: 'stroke-gold',
    fillClass: 'fill-gold',
  },
  rose: {
    border: 'hover:border-rose-400/75 data-[active=true]:border-rose-400',
    badge: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
    dot: 'bg-rose-400',
    strokeClass: 'stroke-rose-400',
    fillClass: 'fill-rose-400',
  },
  sky: {
    border: 'hover:border-sky-400/75 data-[active=true]:border-sky-400',
    badge: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
    dot: 'bg-sky-400',
    strokeClass: 'stroke-sky-400',
    fillClass: 'fill-sky-400',
  },
  amber: {
    border: 'hover:border-amber-400/75 data-[active=true]:border-amber-400',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
    dot: 'bg-amber-400',
    strokeClass: 'stroke-amber-400',
    fillClass: 'fill-amber-400',
  },
  violet: {
    border: 'hover:border-violet-400/75 data-[active=true]:border-violet-400',
    badge: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
    dot: 'bg-violet-400',
    strokeClass: 'stroke-violet-400',
    fillClass: 'fill-violet-400',
  },
  emerald: {
    border: 'hover:border-emerald-400/75 data-[active=true]:border-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    dot: 'bg-emerald-400',
    strokeClass: 'stroke-emerald-400',
    fillClass: 'fill-emerald-400',
  },
  cyan: {
    border: 'hover:border-cyan-400/75 data-[active=true]:border-cyan-400',
    badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35',
    dot: 'bg-cyan-400',
    strokeClass: 'stroke-cyan-400',
    fillClass: 'fill-cyan-400',
  },
  orange: {
    border: 'hover:border-orange-400/75 data-[active=true]:border-orange-400',
    badge: 'bg-orange-500/15 text-orange-400 border-orange-500/35',
    dot: 'bg-orange-400',
    strokeClass: 'stroke-orange-400',
    fillClass: 'fill-orange-400',
  },
  yellow: {
    border: 'hover:border-yellow-400/75 data-[active=true]:border-yellow-400',
    badge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/35',
    dot: 'bg-yellow-400',
    strokeClass: 'stroke-yellow-400',
    fillClass: 'fill-yellow-400',
  },
  indigo: {
    border: 'hover:border-indigo-400/75 data-[active=true]:border-indigo-400',
    badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
    dot: 'bg-indigo-400',
    strokeClass: 'stroke-indigo-400',
    fillClass: 'fill-indigo-400',
  },
  teal: {
    border: 'hover:border-teal-400/75 data-[active=true]:border-teal-400',
    badge: 'bg-teal-500/15 text-teal-400 border-teal-500/35',
    dot: 'bg-teal-400',
    strokeClass: 'stroke-teal-400',
    fillClass: 'fill-teal-400',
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

  // Inline branch preview cards inside the Mind Map drawer
  const [expandedBranchCode, setExpandedBranchCode] = useState<string | null>(null);
  const [inlineBranchArticles, setInlineBranchArticles] = useState<BibleSectionArticleSummary[]>([]);
  const [loadingInlineBranch, setLoadingInlineBranch] = useState(false);
  const inlineReqRef = useRef(0);

  const { isBookmarked, toggleBookmark } = useBibleLibrary();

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

  const totalSubBranches = useMemo(
    () => ENCYCLOPEDIA_SECTIONS.reduce((sum, g) => sum + g.sectionCodes.length, 0),
    []
  );

  const highlightedId = hoveredId ?? activeId;
  const activeGroup: EncyclopediaSection =
    ENCYCLOPEDIA_SECTIONS.find((g) => g.id === activeId) ?? ENCYCLOPEDIA_SECTIONS[0];
  const activeSummary = groupSummaries.get(activeGroup.id) ?? { sections: [], docCount: 0 };
  const activeStyle = ACCENT_STYLES[activeGroup.accent] ?? ACCENT_STYLES.gold;
  const expandedBranchMeta = expandedBranchCode ? sectionByCode.get(expandedBranchCode) : undefined;

  const handleSelectGroup = (groupId: string) => {
    setActiveId(groupId);
    setExpandedBranchCode(null);
    setInlineBranchArticles([]);
  };

  const handleToggleInlineBranch = (sec: BibleSection) => {
    if (expandedBranchCode === sec.code) {
      setExpandedBranchCode(null);
      setInlineBranchArticles([]);
      return;
    }

    const seq = ++inlineReqRef.current;
    setExpandedBranchCode(sec.code);
    setInlineBranchArticles([]);
    setLoadingInlineBranch(true);
    getBibleSectionArticles(sec.id, 1, 8)
      .then((res) => {
        if (seq !== inlineReqRef.current) return;
        setInlineBranchArticles(res.items || []);
      })
      .catch(() => {
        if (seq !== inlineReqRef.current) return;
        setInlineBranchArticles([]);
      })
      .finally(() => {
        if (seq === inlineReqRef.current) {
          setLoadingInlineBranch(false);
        }
      });
  };

  const svgHeight = 560;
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
        className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-l from-card via-nav/95 to-canvas/90 transition-all duration-quick ${style.border} ${
          isActive
            ? 'shadow-gold ring-1 ring-gold/50'
            : isHighlighted
            ? 'border-gold/55 shadow-elevated'
            : 'border-line/90 hover:shadow-elevated'
        }`}
      >
        {/* Active Right Accent Strip */}
        <span
          aria-hidden="true"
          className={`absolute inset-y-2 right-0 w-1 rounded-l-full transition-opacity ${style.dot} ${
            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
          }`}
        />

        <div className={`flex items-center justify-between gap-2 ${compact ? 'p-2.5 pr-3' : 'px-3 py-2.5 pr-3.5'}`}>
          <button
            type="button"
            aria-pressed={isActive}
            onClick={() => handleSelectGroup(group.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-canvas text-lg shadow-sm transition-transform group-hover:scale-105 ${style.badge}`}
            >
              {group.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="rounded-md bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-black text-gold">
                  {group.number}
                </span>
                <span className="truncate font-cairo text-xs font-bold leading-snug text-content transition-colors group-hover:text-gold sm:text-[13px]">
                  {group.title}
                </span>
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-content-muted">
                <span>{group.sectionCodes.length} فروع</span>
                {summary.docCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="font-mono text-content-secondary">
                      {summary.docCount.toLocaleString('ar-EG')} وثيقة
                    </span>
                  </>
                )}
              </span>
            </span>
          </button>

          <Link
            href={`/bible/section/${group.id}`}
            aria-label={`افتح قسم ${group.title}`}
            title={`فتح ${group.title}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-gold transition-all hover:border-gold hover:bg-gold hover:text-brand-on"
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
      className={`relative overflow-hidden rounded-3xl border-2 border-gold/40 bg-gradient-to-br from-nav via-canvas to-card font-cairo shadow-overlay ${className}`}
    >
      {/* Ambient top hairline & soft gold aura */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-gold to-transparent" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-60 w-[440px] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl" />

      {/* Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line/75 bg-nav/60 px-4 py-4 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-gold/40 bg-gold/15 text-gold shadow-sm">
            <Network className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-xl font-bold leading-snug text-content sm:text-2xl">
                الخريطة الذهنية للموسوعة
              </h2>
              <span className="rounded-full border border-gold/35 bg-gold/15 px-2.5 py-0.5 text-[11px] font-black text-gold">
                11 قسماً • {totalSubBranches} فرعاً
              </span>
            </div>
            <p className="mt-0.5 text-xs text-content-muted">
              اضغط أي قسم لفتح فروعه وبطاقاته مباشرة ({totalArticles.toLocaleString('ar-EG')} وثيقة داخل الموقع)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {variant !== 'full' && (
            <Link
              href="/bible"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3.5 text-xs font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>دخول الموسوعة الكاملة</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => (onOpenSearch ? onOpenSearch() : setInternalSearchOpen(true))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 text-xs font-bold text-content transition-colors hover:border-gold/55 hover:text-gold"
          >
            <Search className="h-4 w-4 text-gold" aria-hidden="true" />
            <span>بحث</span>
          </button>
          {onOpenReader && (
            <button
              type="button"
              onClick={onOpenReader}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gold px-3.5 text-xs font-black text-brand-on shadow-gold transition-colors hover:bg-warning"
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
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary transition-colors hover:border-gold/55 hover:text-gold"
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
        <div className="relative z-10 space-y-5 p-4 sm:p-6">
          {/* Desktop / Tablet Radial Mind Map with Glowing Dual-Path SVG Connectors */}
          <div className="relative hidden min-h-[560px] md:block">
            <svg
              aria-hidden="true"
              data-testid="mindmap-connectors"
              viewBox={`0 0 1000 ${svgHeight}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {RIGHT_BRANCHES.map((group, idx) => {
                const targetY = ((idx + 0.5) / RIGHT_BRANCHES.length) * svgHeight;
                const isActive = highlightedId === group.id;
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                const d = `M 500 ${centerY} C 595 ${centerY}, 590 ${targetY}, 682 ${targetY}`;
                return (
                  <g key={`r-${group.id}`}>
                    {isActive && (
                      <path
                        d={d}
                        fill="none"
                        strokeWidth={9}
                        strokeOpacity={0.18}
                        className={style.strokeClass}
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      strokeWidth={isActive ? 3 : 1.75}
                      strokeOpacity={isActive ? 0.95 : 0.45}
                      className={`transition-all duration-quick ${
                        isActive ? style.strokeClass : 'stroke-line'
                      }`}
                    />
                    <circle
                      cx={682}
                      cy={targetY}
                      r={isActive ? 5.5 : 3.2}
                      className={isActive ? style.fillClass : 'fill-content-muted'}
                    />
                  </g>
                );
              })}

              {LEFT_BRANCHES.map((group, idx) => {
                const targetY = ((idx + 0.5) / LEFT_BRANCHES.length) * svgHeight;
                const isActive = highlightedId === group.id;
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                const d = `M 500 ${centerY} C 405 ${centerY}, 410 ${targetY}, 318 ${targetY}`;
                return (
                  <g key={`l-${group.id}`}>
                    {isActive && (
                      <path
                        d={d}
                        fill="none"
                        strokeWidth={9}
                        strokeOpacity={0.18}
                        className={style.strokeClass}
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      strokeWidth={isActive ? 3 : 1.75}
                      strokeOpacity={isActive ? 0.95 : 0.45}
                      className={`transition-all duration-quick ${
                        isActive ? style.strokeClass : 'stroke-line'
                      }`}
                    />
                    <circle
                      cx={318}
                      cy={targetY}
                      r={isActive ? 5.5 : 3.2}
                      className={isActive ? style.fillClass : 'fill-content-muted'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* 3-Column RTL Grid: Right 6 | Center Medallion | Left 5 */}
            <div className="relative z-10 grid min-h-[560px] grid-cols-[minmax(0,32%)_minmax(0,36%)_minmax(0,32%)] items-stretch gap-0">
              <div className="flex flex-col justify-around gap-2.5 pl-2">
                {RIGHT_BRANCHES.map((g) => renderNodeCard(g))}
              </div>

              {/* Center Medallion Hub */}
              <div className="flex items-center justify-center px-6">
                <div className="relative flex aspect-square w-full max-w-[260px] flex-col items-center justify-center gap-2 rounded-full border-2 border-gold/65 bg-gradient-to-b from-card via-nav to-canvas p-6 text-center shadow-overlay ring-8 ring-gold/5">
                  <div className="pointer-events-none absolute inset-2.5 rounded-full border border-dashed border-gold/35" />
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/45 bg-gold/15 text-gold shadow-inner">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-editorial text-base font-bold leading-snug text-content">
                    موسوعة
                    <br />
                    مدرسة الكاروز
                  </h3>
                  <div className="rounded-full border border-gold/40 bg-gold/15 px-3 py-0.5 text-[11px] font-black text-gold">
                    11 قسماً معتمداً
                  </div>
                  <p className="text-[11px] font-bold text-content-secondary">
                    <span className="font-mono">{totalArticles.toLocaleString('ar-EG')}</span> مقالة •{' '}
                    <span className="font-mono">{totalSubBranches}</span> فرعاً
                  </p>
                  <div className="mt-1 inline-flex max-w-[180px] items-center gap-1.5 rounded-full border border-line bg-canvas/90 px-2.5 py-0.5 text-[10px] font-bold text-gold">
                    <span aria-hidden="true">{activeGroup.icon}</span>
                    <span className="truncate">{activeGroup.title}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-around gap-2.5 pr-2">
                {LEFT_BRANCHES.map((g) => renderNodeCard(g))}
              </div>
            </div>
          </div>

          {/* Mobile Vertical Tree Spine with Inline Sub-Branch Expansion (sibling to node!) */}
          <div className="space-y-3 md:hidden">
            <div className="rounded-2xl border-2 border-gold/50 bg-gradient-to-l from-gold/15 via-card to-nav p-4 text-center shadow-elevated">
              <div className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-gold/35 bg-gold/10 px-3 py-0.5 text-[11px] font-black text-gold">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>موسوعة مدرسة الكاروز</span>
              </div>
              <p className="text-xs font-bold text-content">
                11 قسماً رئيسياً • {totalSubBranches} فرعاً •{' '}
                {totalArticles.toLocaleString('ar-EG')} مقالة
              </p>
            </div>

            <div className="relative space-y-2.5 pr-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 right-2 top-1 w-0.5 rounded-full bg-gradient-to-b from-gold via-line to-gold/40"
              />
              {ENCYCLOPEDIA_SECTIONS.map((group) => {
                const style = ACCENT_STYLES[group.accent] ?? ACCENT_STYLES.gold;
                const isActive = activeId === group.id;
                const summary = groupSummaries.get(group.id) ?? { sections: [], docCount: 0 };
                return (
                  <div key={`m-${group.id}`} className="space-y-2">
                    <div className="relative">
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

                    {/* Sibling expanded sub-branch list on mobile */}
                    {isActive && summary.sections.length > 0 && (
                      <div className="bible-drawer-animate mr-2 space-y-1.5 rounded-2xl border border-gold/25 bg-card/75 p-2.5">
                        {summary.sections.map((sec) => (
                          <div
                            key={`mob-br-${sec.code}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-canvas px-3 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span aria-hidden="true">{sec.icon || '📄'}</span>
                              <span className="truncate font-bold text-content">{sec.title}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExplorerCode(sec.code)}
                              className="shrink-0 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1 text-[10px] font-bold text-gold hover:bg-gold hover:text-brand-on"
                            >
                              فتح البطاقات
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Section Branch Cards Drawer */}
          <div
            data-testid="mindmap-active-drawer"
            className="space-y-4 rounded-3xl border border-gold/40 bg-gradient-to-br from-card/95 via-nav/95 to-canvas/90 p-4 shadow-elevated sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/75 pb-4">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-2xl shadow-sm ${activeStyle.badge}`}
                >
                  {activeGroup.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-canvas px-2 py-0.5 font-mono text-xs font-black text-gold">
                      {activeGroup.number}
                    </span>
                    <h3 className="text-lg font-extrabold leading-snug text-content sm:text-xl">
                      {activeGroup.title}
                    </h3>
                    <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-bold text-gold">
                      {activeGroup.sectionCodes.length} فروع
                    </span>
                    {activeSummary.docCount > 0 && (
                      <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-bold text-content-secondary">
                        {activeSummary.docCount.toLocaleString('ar-EG')} وثيقة
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-content-muted sm:text-sm">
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gold px-4 text-xs font-black text-brand-on shadow-gold transition-colors hover:bg-warning"
                >
                  <span>استعراض القسم الكامل</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Sub-Branches Grid (Rich Branch Cards) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeSummary.sections.length > 0
                ? activeSummary.sections.map((sec) => {
                    const isInlineOpen = expandedBranchCode === sec.code;
                    return (
                      <div
                        key={sec.code}
                        className={`group flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-all duration-quick ${
                          isInlineOpen
                            ? 'border-gold bg-card shadow-gold'
                            : 'border-line/85 bg-canvas/85 hover:border-gold/55 hover:bg-nav'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/bible/section/${sec.code}`}
                              className="flex min-w-0 flex-1 items-center gap-2 text-right transition-colors hover:text-gold"
                            >
                              <span
                                aria-hidden="true"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold/25 bg-gold/10 text-base"
                              >
                                {sec.icon || '📄'}
                              </span>
                              <span className="line-clamp-2 text-sm font-extrabold leading-snug text-content group-hover:text-gold">
                                {sec.title}
                              </span>
                            </Link>
                            <span className="shrink-0 rounded-full border border-line bg-nav px-2.5 py-0.5 font-mono text-[10px] font-bold text-gold">
                              {sec.doc_count.toLocaleString('ar-EG')}
                            </span>
                          </div>
                          {sec.description && (
                            <p className="line-clamp-2 text-[11px] leading-relaxed text-content-muted">
                              {sec.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setExplorerCode(sec.code)}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl border border-gold/40 bg-gold/15 px-2.5 text-[11px] font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                          >
                            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>فتح البطاقات</span>
                          </button>
                          <button
                            type="button"
                            aria-expanded={isInlineOpen}
                            onClick={() => handleToggleInlineBranch(sec)}
                            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
                              isInlineOpen
                                ? 'border-gold bg-gold text-brand-on'
                                : 'border-line bg-nav text-content-secondary hover:border-gold/50 hover:text-gold'
                            }`}
                          >
                            <span>{isInlineOpen ? 'إخفاء' : 'عرض سريع'}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${
                                isInlineOpen ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })
                : activeGroup.sectionCodes.map((code) => (
                    <div
                      key={code}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-canvas p-3.5"
                    >
                      <Link
                        href={`/bible/section/${code}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-content transition-colors hover:text-gold"
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${activeStyle.dot}`}
                          aria-hidden="true"
                        />
                        <span>فتح الفرع</span>
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExplorerCode(code)}
                        aria-label={`معاينة منبثقة للفرع ${code}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-gold/40 bg-gold/10 px-2.5 text-[11px] font-bold text-gold hover:bg-gold hover:text-brand-on"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>فتح البطاقات</span>
                      </button>
                    </div>
                  ))}
            </div>

            {/* Inline Branch Article Cards Tray */}
            {expandedBranchCode && expandedBranchMeta && (
              <div
                data-testid="mindmap-inline-articles"
                className="bible-drawer-animate space-y-3 rounded-2xl border border-gold/35 bg-canvas/90 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="text-lg">
                      {expandedBranchMeta.icon || '📄'}
                    </span>
                    <h4 className="text-sm font-black text-content">
                      بطاقات فرع: {expandedBranchMeta.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExplorerCode(expandedBranchMeta.code)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gold px-3 text-xs font-black text-brand-on hover:bg-warning"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>عرض كل البطاقات ({expandedBranchMeta.doc_count.toLocaleString('ar-EG')})</span>
                  </button>
                </div>

                {loadingInlineBranch ? (
                  <div className="py-8 text-center">
                    <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold" aria-hidden="true" />
                  </div>
                ) : inlineBranchArticles.length === 0 ? (
                  <p className="py-6 text-center text-xs text-content-muted">
                    لا توجد بطاقات متاحة حالياً في هذا الفرع
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {inlineBranchArticles.map((art) => (
                      <EncyclopediaArticleCard
                        key={art.id}
                        article={art}
                        viewMode="grid"
                        sectionIcon={expandedBranchMeta.icon}
                        sectionTitle={expandedBranchMeta.title}
                        isBookmarked={isBookmarked(art.id)}
                        onOpen={(id) => setPreviewArticleId(id)}
                        onToggleBookmark={(item) =>
                          toggleBookmark({
                            id: item.id,
                            title: item.title,
                            sectionTitle: expandedBranchMeta.title,
                            sectionCode: expandedBranchMeta.code,
                            bookName: item.book,
                            chapterNum: item.ch,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <SectionExplorerModal
        isOpen={Boolean(explorerCode)}
        initialCode={explorerCode}
        onClose={() => setExplorerCode(null)}
      />

      {!onOpenSearch && (
        <BibleSearchModal
          isOpen={internalSearchOpen}
          onClose={() => setInternalSearchOpen(false)}
          onSelectArticle={(id) => {
            setInternalSearchOpen(false);
            setPreviewArticleId(id);
          }}
        />
      )}

      <ArticleQuickModal
        articleId={previewArticleId}
        isOpen={previewArticleId !== null}
        onClose={() => setPreviewArticleId(null)}
      />
    </section>
  );
}
