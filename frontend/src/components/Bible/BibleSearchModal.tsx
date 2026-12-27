'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  Loader2,
  BookOpen,
  Sparkles,
  Clock,
  ExternalLink,
  Star,
  Trash2,
  Eye,
} from 'lucide-react';
import {
  getBibleCategories,
  searchBibleEncyclopedia,
  getBibleStats,
  type BibleSearchResult,
} from '@/lib/api/bible';
import { ENCYCLOPEDIA_SECTIONS } from '@/lib/bible/encyclopedia-sections';
import {
  clearRecentSearches,
  getRecentSearches,
  recordRecentSearch,
  useBibleLibrary,
} from '@/lib/bible/bookmarks-storage';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface BibleSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectArticle: (articleId: number) => void;
  sectionId?: number;
}

interface SearchState {
  query: string;
  results: BibleSearchResult[];
  total: number;
  loading: boolean;
  searched: boolean;
  /** Tokens the backend widened by prefix expansion, e.g. "المسي" -> المسيح. */
  expandedTokens?: string[];
}

const SUGGESTED_TOPICS = [
  'الموعظة على الجبل',
  'سفر التكوين',
  'مخطوطات قمران',
  'الأجبية',
  'رحلات بولس الرسول',
  'القديس أثناسيوس',
  'القداس الباسيلي',
  'معجم الكتاب المقدس',
];

export default function BibleSearchModal({
  isOpen,
  onClose,
  onSelectArticle,
  sectionId,
}: BibleSearchModalProps) {
  const [searchState, setSearchState] = useState<SearchState>({
    query: '',
    results: [],
    total: 0,
    loading: false,
    searched: false,
  });
  const [articleCount, setArticleCount] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [scopeToSection, setScopeToSection] = useState<boolean>(Boolean(sectionId));
  const [categorySectionIds, setCategorySectionIds] = useState<Record<string, Set<number>>>({});
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [previewArticleId, setPreviewArticleId] = useState<number | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);
  const { isBookmarked, toggleBookmark } = useBibleLibrary();

  useEffect(() => {
    if (!isOpen) {
      searchSeqRef.current += 1;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setSearchState({
        query: '',
        results: [],
        total: 0,
        loading: false,
        searched: false,
      });
      setSelectedCategoryId('all');
      setPreviewArticleId(null);
      return;
    }

    setScopeToSection(Boolean(sectionId));
    setRecentSearches(getRecentSearches());

    let cancelled = false;
    if (articleCount === null) {
      getBibleStats()
        .then((s) => {
          if (!cancelled) setArticleCount(s.total_articles ?? null);
        })
        .catch(() => {
          /* header count is cosmetic -- never block search on it */
        });
    }

    if (Object.keys(categorySectionIds).length === 0) {
      getBibleCategories()
        .then((cats) => {
          if (cancelled) return;
          const map: Record<string, Set<number>> = {};
          for (const cat of cats) {
            map[cat.code] = new Set((cat.sections || []).map((s) => s.id));
          }
          setCategorySectionIds(map);
        })
        .catch(() => {
          /* category filter degrades gracefully if metadata fails */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, articleCount, sectionId, categorySectionIds]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const executeSearch = async (
    searchQuery: string,
    opts?: { categoryId?: string; useSectionScope?: boolean }
  ) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearchState({
        query: searchQuery,
        results: [],
        total: 0,
        loading: false,
        searched: false,
      });
      return;
    }

    const activeCat = opts?.categoryId ?? selectedCategoryId;
    const activeScopeSection = opts?.useSectionScope ?? scopeToSection;
    const seq = ++searchSeqRef.current;

    setSearchState((prev) => ({
      ...prev,
      loading: true,
      searched: true,
      query: searchQuery,
    }));

    try {
      const catSectionIds =
        activeCat !== 'all' && !activeScopeSection && categorySectionIds[activeCat]
          ? Array.from(categorySectionIds[activeCat])
          : [];

      let hits: BibleSearchResult[] = [];
      let totalHits = 0;
      let expandedTokens: string[] | undefined;

      if (catSectionIds.length > 0 && catSectionIds.length <= 6) {
        // Query each sub-section in small categories (e.g. manuscripts, atlas) so results
        // are never crowded out by the global top 60 hits.
        const responses = await Promise.all(
          catSectionIds.map((secId) =>
            searchBibleEncyclopedia(trimmed, { limit: 25, sectionId: secId })
          )
        );
        if (seq !== searchSeqRef.current) return;
        const dedup = new Map<number, BibleSearchResult>();
        for (const r of responses) {
          if (r.prefix_expanded?.length) expandedTokens = r.prefix_expanded;
          totalHits += r.total || (r.results || r.items || []).length;
          for (const item of r.results || r.items || []) {
            if (!dedup.has(item.id)) dedup.set(item.id, item);
          }
        }
        hits = Array.from(dedup.values())
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
          .slice(0, 40);
      } else {
        const requestLimit = activeCat !== 'all' && !activeScopeSection ? 60 : 24;
        const response = await searchBibleEncyclopedia(trimmed, {
          limit: requestLimit,
          sectionId: activeScopeSection && sectionId && sectionId > 0 ? sectionId : undefined,
        });
        if (seq !== searchSeqRef.current) return;
        hits = response.results || response.items || [];
        totalHits = response.total || hits.length;
        expandedTokens = response.prefix_expanded;
      }

      if (trimmed.length >= 2 && hits.length > 0) {
        recordRecentSearch(trimmed);
        setRecentSearches(getRecentSearches());
      }
      setSearchState((prev) => ({
        ...prev,
        results: hits,
        total: totalHits,
        loading: false,
        expandedTokens,
      }));
    } catch (error) {
      if (seq !== searchSeqRef.current) return;
      console.error('Search error:', error);
      setSearchState((prev) => ({
        ...prev,
        results: [],
        total: 0,
        loading: false,
        expandedTokens: undefined,
      }));
    }
  };

  const handleInputChange = (value: string) => {
    setSearchState((prev) => ({ ...prev, query: value }));

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      void executeSearch(value);
    }, 350);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      void executeSearch(searchState.query);
    }
  };

  const handleCategoryChange = (catId: string) => {
    setSelectedCategoryId(catId);
    if (catId !== 'all' && scopeToSection) {
      setScopeToSection(false);
    }
    if (searchState.query.trim()) {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      void executeSearch(searchState.query, {
        categoryId: catId,
        useSectionScope: catId === 'all' ? scopeToSection : false,
      });
    }
  };

  const handleQuickTopic = (topic: string) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setSearchState((prev) => ({ ...prev, query: topic }));
    void executeSearch(topic);
  };

  const filteredResults = useMemo(() => {
    if (scopeToSection || selectedCategoryId === 'all') {
      return searchState.results;
    }
    const allowedIds = categorySectionIds[selectedCategoryId];
    if (!allowedIds || allowedIds.size === 0) {
      return searchState.results;
    }
    return searchState.results
      .filter((r) => allowedIds.has(r.section_id))
      .slice(0, 25);
  }, [searchState.results, scopeToSection, selectedCategoryId, categorySectionIds]);

  const containerRef = useFocusTrap(isOpen, onClose, undefined, { lockScroll: true });

  if (!isOpen) return null;

  const { query, total, loading, searched, expandedTokens } = searchState;
  const displayedCount =
    selectedCategoryId !== 'all' && !scopeToSection ? filteredResults.length : total;

  return (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label="البحث في الموسوعة"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-canvas/85 p-2 backdrop-blur-md sm:p-4"
        dir="rtl"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-gold/35 bg-canvas shadow-overlay sm:mt-8 sm:max-h-[88dvh] md:mt-14"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-line/80 bg-nav/90 p-4 sm:px-6 sm:py-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl border border-gold/30 bg-gold/15 p-2.5">
                <Search className="h-5 w-5 text-gold" aria-hidden="true" />
              </div>
              <div>
                <h3 className="flex items-center gap-2 text-base font-black text-content">
                  <span>البحث في الموسوعة</span>
                  <Sparkles className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                </h3>
                <p className="mt-0.5 text-xs text-content-muted">
                  {articleCount === null
                    ? 'البحث الفوري في الموسوعة'
                    : `البحث الفوري في ${articleCount.toLocaleString('ar-EG')} مقال ووثيقة`}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="اغلاق"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-all hover:border-gold/50 hover:text-content"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Search Input & Category Filter Chips */}
          <div className="space-y-3 border-b border-line/80 bg-card/50 p-4 sm:px-6 shrink-0">
            <div className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="ابحث في الكتاب المقدس، التفاسير، الأطلس، اللاهوتيات..."
                autoFocus
                aria-label="ابحث في الموسوعة"
                className="w-full rounded-2xl border border-line bg-canvas px-5 py-3.5 pl-12 pr-12 text-[16px] text-content placeholder-content-muted focus:border-gold focus:outline-none md:text-sm"
              />
              <Search
                className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
              {loading ? (
                <Loader2
                  className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-gold"
                  aria-hidden="true"
                />
              ) : query ? (
                <button
                  type="button"
                  aria-label="مسح البحث"
                  onClick={() => handleInputChange('')}
                  className="absolute left-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-content-muted hover:text-content"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Scope Toggle (when opened inside a specific section) */}
            {sectionId && sectionId > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={scopeToSection}
                  onClick={() => {
                    setScopeToSection(true);
                    setSelectedCategoryId('all');
                    if (searchState.query.trim()) {
                      void executeSearch(searchState.query, {
                        categoryId: 'all',
                        useSectionScope: true,
                      });
                    }
                  }}
                  className={`min-h-[34px] rounded-xl px-3 text-xs font-bold transition-colors ${
                    scopeToSection
                      ? 'bg-gold text-brand-on'
                      : 'border border-line bg-canvas text-content-secondary hover:border-gold/50'
                  }`}
                >
                  هذا القسم فقط
                </button>
                <button
                  type="button"
                  aria-pressed={!scopeToSection}
                  onClick={() => {
                    setScopeToSection(false);
                    if (searchState.query.trim()) {
                      void executeSearch(searchState.query, {
                        useSectionScope: false,
                      });
                    }
                  }}
                  className={`min-h-[34px] rounded-xl px-3 text-xs font-bold transition-colors ${
                    !scopeToSection
                      ? 'bg-gold text-brand-on'
                      : 'border border-line bg-canvas text-content-secondary hover:border-gold/50'
                  }`}
                >
                  كل الموسوعة
                </button>
              </div>
            )}

            {/* 11-Category Quick Filter Chips */}
            {!scopeToSection && (
              <div
                aria-label="تصفية النتائج حسب القسم"
                className="flex gap-1.5 overflow-x-auto pb-1"
              >
                <button
                  type="button"
                  aria-pressed={selectedCategoryId === 'all'}
                  onClick={() => handleCategoryChange('all')}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    selectedCategoryId === 'all'
                      ? 'bg-gold text-brand-on'
                      : 'border border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-content'
                  }`}
                >
                  الكل (11)
                </button>
                {ENCYCLOPEDIA_SECTIONS.map((sec) => {
                  const active = selectedCategoryId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleCategoryChange(sec.id)}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-gold text-brand-on'
                          : 'border border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-content'
                      }`}
                    >
                      <span aria-hidden="true">{sec.icon}</span>
                      <span>{sec.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Results / Discovery */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {loading && !searchState.results.length ? (
              <div className="p-12 text-center">
                <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin text-gold" aria-hidden="true" />
                <p className="text-sm text-content-muted">جاري البحث في الفهارس...</p>
              </div>
            ) : searched && filteredResults.length === 0 ? (
              <div className="p-12 text-center">
                <BookOpen className="mx-auto mb-4 h-12 w-12 text-content-muted" aria-hidden="true" />
                <p className="text-sm font-medium text-content-muted">
                  لم يتم العثور على نتائج للبحث &ldquo;{query}&rdquo;
                  {selectedCategoryId !== 'all' ? ' داخل القسم المحدد' : ''}
                </p>
                {selectedCategoryId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleCategoryChange('all')}
                    className="mt-4 min-h-[40px] rounded-xl border border-gold/40 bg-gold/10 px-4 text-xs font-bold text-gold hover:bg-gold hover:text-brand-on"
                  >
                    البحث في جميع الأقسام
                  </button>
                )}
              </div>
            ) : filteredResults.length > 0 ? (
              <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-xs text-content-muted">
                  <span>
                    تم العثور على{' '}
                    <span className="font-bold text-gold">{displayedCount.toLocaleString('ar-EG')}</span>{' '}
                    نتيجة
                    {selectedCategoryId !== 'all' ? ' ضمن القسم المحدد' : ''}
                  </span>
                  <span className="text-[11px]">انقر للمعاينة الفورية دون مغادرة نتائج البحث</span>
                </div>
                {expandedTokens && expandedTokens.length > 0 && (
                  <div className="mx-2 mb-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
                    لم يُعثر على &ldquo;{expandedTokens.join('، ')}&rdquo; ككلمة كاملة — هذه نتائج تقريبية لكلمات مشابهة.
                  </div>
                )}
                {filteredResults.map((result) => {
                  const saved = isBookmarked(result.id);
                  return (
                    <div
                      key={result.id}
                      onClick={() => setPreviewArticleId(result.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewArticleId(result.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className="group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-line/70 bg-nav/60 p-4 text-right transition-all hover:border-gold/60 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-content transition-colors group-hover:text-gold">
                            {result.title}
                          </h4>
                          {result.section_title && (
                            <span className="shrink-0 rounded-lg border border-line bg-canvas px-2 py-0.5 text-[10px] font-bold text-content-secondary">
                              {result.section_title}
                            </span>
                          )}
                        </div>
                        {result.snippet && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-content-secondary">
                            {result.snippet}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-content-muted">
                          <span className="inline-flex items-center gap-1 font-bold text-gold">
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>معاينة منبثقة</span>
                          </span>
                          {result.book_name && (
                            <span>
                              • {result.book_name}
                              {result.chapter_num && result.chapter_num > 0
                                ? ` - الإصحاح ${result.chapter_num}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-center gap-1.5 sm:flex-row">
                        <button
                          type="button"
                          aria-label={saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                          aria-pressed={saved}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBookmark({
                              id: result.id,
                              title: result.title,
                              sectionTitle: result.section_title,
                              bookName: result.book_name,
                              chapterNum: result.chapter_num,
                            });
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                            saved
                              ? 'border-gold bg-gold/20 text-gold'
                              : 'border-line bg-canvas text-content-muted hover:border-gold/50 hover:text-gold'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`فتح ${result.title} كصفحة كاملة`}
                          title="فتح كصفحة كاملة"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectArticle(result.id);
                            onClose();
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/50 hover:text-gold"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-6 p-5 sm:p-6">
                {recentSearches.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black text-content-secondary">
                        <Clock className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                        <span>عمليات البحث الأخيرة</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearRecentSearches();
                          setRecentSearches([]);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-content-muted hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>مسح</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => handleQuickTopic(term)}
                          className="rounded-xl border border-line bg-nav px-3 py-1.5 text-xs font-bold text-content transition-colors hover:border-gold/60 hover:text-gold"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-gold">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>موضوعات مقترحة للاستكشاف السريع</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_TOPICS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => handleQuickTopic(topic)}
                        className="rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-xs font-bold text-content transition-colors hover:border-gold hover:bg-gold hover:text-brand-on"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ArticleQuickModal
        articleId={previewArticleId}
        isOpen={previewArticleId !== null}
        onClose={() => setPreviewArticleId(null)}
      />
    </>
  );
}
