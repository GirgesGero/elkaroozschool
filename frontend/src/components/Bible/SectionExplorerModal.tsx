'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Grid,
  List,
  Loader2,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  getBibleCategories,
  getBibleSectionArticles,
  getBibleSections,
  searchBibleEncyclopedia,
  type BibleSection,
  type BibleSectionArticleSummary,
} from '@/lib/api/bible';
import {
  ENCYCLOPEDIA_SECTIONS,
  LEGACY_CATEGORY_ALIASES,
  LEGACY_SECTION_ALIASES,
} from '@/lib/bible/encyclopedia-sections';
import { useBibleLibrary } from '@/lib/bible/bookmarks-storage';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface SectionExplorerModalProps {
  isOpen: boolean;
  initialCode: string | null;
  onClose: () => void;
}

function getPageNumbers(current: number, total: number): number[] {
  const set = new Set<number>([1, total]);
  for (let p = current - 1; p <= current + 1; p += 1) {
    if (p >= 1 && p <= total) set.add(p);
  }
  return Array.from(set).sort((a, b) => a - b);
}

export default function SectionExplorerModal({
  isOpen,
  initialCode,
  onClose,
}: SectionExplorerModalProps) {
  const open = isOpen && Boolean(initialCode);
  const containerRef = useFocusTrap(open, onClose, undefined, { lockScroll: true });
  const sectionReqRef = useRef(0);
  const articlesReqRef = useRef(0);
  const searchReqRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [sections, setSections] = useState<BibleSection[]>([]);
  const [selectedSection, setSelectedSection] = useState<BibleSection | null>(null);
  const [activeCategoryCode, setActiveCategoryCode] = useState<string>('');
  const [articles, setArticles] = useState<BibleSectionArticleSummary[]>([]);
  const [searchHits, setSearchHits] = useState<BibleSectionArticleSummary[] | null>(null);
  const [totalArticles, setTotalArticles] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingSections, setLoadingSections] = useState(false);
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [previewArticleId, setPreviewArticleId] = useState<number | null>(null);

  const { isBookmarked, toggleBookmark } = useBibleLibrary();

  const loadArticles = useCallback(async (sectionId: number, page = 1) => {
    const reqId = ++articlesReqRef.current;
    setLoadingArticles(true);
    try {
      const response = await getBibleSectionArticles(sectionId, page, 24);
      if (reqId !== articlesReqRef.current) return;
      setArticles(response.items || []);
      setTotalArticles(response.total || 0);
      setCurrentPage(response.page || 1);
      setTotalPages(response.total_pages || 1);
    } catch {
      if (reqId !== articlesReqRef.current) return;
      setArticles([]);
      setTotalArticles(0);
      setTotalPages(1);
    } finally {
      if (reqId === articlesReqRef.current) {
        setLoadingArticles(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open || !initialCode) {
      setQuery('');
      setSearchHits(null);
      setPreviewArticleId(null);
      return;
    }

    const reqId = ++sectionReqRef.current;
    setLoadingSections(true);
    setQuery('');
    setSearchHits(null);

    (async () => {
      try {
        const allSections = await getBibleSections();
        if (reqId !== sectionReqRef.current) return;
        const normalized =
          LEGACY_SECTION_ALIASES[initialCode] ??
          LEGACY_CATEGORY_ALIASES[initialCode] ??
          initialCode;
        const directMatch = allSections.find(
          (s) => s.code === normalized || String(s.id) === normalized
        );

        let categorySections: BibleSection[] = [];
        let initialSection: BibleSection | null = null;
        let resolvedCategoryCode = normalized;

        if (directMatch) {
          const cats = await getBibleCategories();
          const parentCat = cats.find((c) => c.id === directMatch.category_id);
          resolvedCategoryCode = parentCat?.code || directMatch.category_code || normalized;
          categorySections = await getBibleSections(parentCat?.code);
          initialSection = directMatch;
        } else {
          categorySections = await getBibleSections(normalized);
          if (categorySections.length === 0) {
            const group = ENCYCLOPEDIA_SECTIONS.find((g) => g.id === normalized);
            if (group) {
              categorySections = group.sectionCodes
                .map((c) => allSections.find((s) => s.code === c))
                .filter((s): s is BibleSection => Boolean(s));
            }
          }
          if (categorySections.length > 0) {
            initialSection = categorySections[0];
          }
        }

        if (reqId !== sectionReqRef.current) return;
        setActiveCategoryCode(resolvedCategoryCode);
        setSections(categorySections);
        setSelectedSection(initialSection);
        setCurrentPage(1);
        if (initialSection) {
          void loadArticles(initialSection.id, 1);
        } else {
          setArticles([]);
          setTotalArticles(0);
        }
      } catch {
        if (reqId !== sectionReqRef.current) return;
        setSections([]);
        setSelectedSection(null);
      } finally {
        if (reqId === sectionReqRef.current) {
          setLoadingSections(false);
        }
      }
    })();
  }, [open, initialCode, loadArticles]);

  useEffect(() => {
    if (!open || !selectedSection) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      searchReqRef.current += 1;
      setSearchHits(null);
      setSearching(false);
      return;
    }

    const reqId = ++searchReqRef.current;
    setSearching(true);
    debounceRef.current = setTimeout(() => {
      searchBibleEncyclopedia(trimmed, {
        sectionId: selectedSection.id,
        limit: 30,
      })
        .then((res) => {
          if (reqId !== searchReqRef.current) return;
          const mapped: BibleSectionArticleSummary[] = (res.results || []).map((r) => ({
            id: r.id,
            slug: r.slug,
            title: r.title,
            subtitle: r.subtitle,
            book: r.book_name,
            ch: r.chapter_num,
          }));
          setSearchHits(mapped);
        })
        .catch(() => {
          if (reqId !== searchReqRef.current) return;
          setSearchHits([]);
        })
        .finally(() => {
          if (reqId === searchReqRef.current) {
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [open, query, selectedSection]);

  const displayedArticles = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (searchHits !== null) return searchHits;
    if (!trimmed) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(trimmed) ||
        (a.book && a.book.toLowerCase().includes(trimmed)) ||
        String(a.id).includes(trimmed)
    );
  }, [articles, query, searchHits]);

  if (!open) return null;

  const groupMeta = ENCYCLOPEDIA_SECTIONS.find((g) => g.id === activeCategoryCode);
  const categoryTitle =
    groupMeta?.title || selectedSection?.category_title || selectedSection?.title || 'استكشاف القسم';
  const categoryIcon = groupMeta?.icon || selectedSection?.icon || '📚';
  const categorySubtitle = groupMeta?.subtitle || selectedSection?.description || '';
  const totalCategoryDocs = sections.reduce((sum, s) => sum + (s.doc_count || 0), 0);
  const pageNumbers = getPageNumbers(currentPage, totalPages);

  const handleSelectSection = (sec: BibleSection) => {
    if (selectedSection?.id === sec.id) return;
    setSelectedSection(sec);
    setQuery('');
    setSearchHits(null);
    setCurrentPage(1);
    setArticles([]);
    void loadArticles(sec.id, 1);
  };

  const handlePageChange = (page: number) => {
    if (!selectedSection || page < 1 || page > totalPages || page === currentPage) return;
    setCurrentPage(page);
    void loadArticles(selectedSection.id, page);
  };

  return (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={`استكشاف قسم ${categoryTitle}`}
        dir="rtl"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 p-2 backdrop-blur-md sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-2 border-gold/40 bg-canvas shadow-overlay sm:h-[88dvh]"
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-nav/95 px-4 py-3.5 sm:px-6 shrink-0">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gold/35 bg-gold/15 text-2xl"
              >
                {categoryIcon}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-black text-content sm:text-lg">
                    {categoryTitle}
                  </h2>
                  {totalCategoryDocs > 0 && (
                    <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-bold text-gold">
                      {totalCategoryDocs.toLocaleString('ar-EG')} وثيقة
                    </span>
                  )}
                </div>
                {categorySubtitle && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-content-muted">{categorySubtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedSection && (
                <Link
                  href={`/bible/section/${activeCategoryCode || selectedSection.code}?section=${selectedSection.code}`}
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3 text-xs font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">فتح صفحة القسم</span>
                </Link>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق مستكشف القسم"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/60 hover:text-content"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Sub-section Tabs */}
          {sections.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-b border-line/70 bg-card/60 px-4 py-2.5 sm:px-6 shrink-0">
              {sections.map((sec) => {
                const active = selectedSection?.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectSection(sec)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-gold text-brand-on shadow-gold'
                        : 'border border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-content'
                    }`}
                  >
                    <span aria-hidden="true">{sec.icon || '📄'}</span>
                    <span>{sec.title}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                        active ? 'bg-canvas/20 text-brand-on' : 'bg-nav text-content-muted'
                      }`}
                    >
                      {sec.doc_count.toLocaleString('ar-EG')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Search & View Toggle Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-nav/60 px-4 py-3 sm:px-6 shrink-0">
            <div className="relative min-w-[200px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`ابحث داخل ${selectedSection?.title || 'هذا القسم'}...`}
                aria-label="ابحث داخل هذا القسم"
                className="w-full rounded-xl border border-line bg-canvas py-2.5 pl-10 pr-10 text-sm text-content placeholder:text-content-muted focus:border-gold focus:outline-none"
              />
              {searching ? (
                <Loader2
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gold"
                />
              ) : query ? (
                <button
                  type="button"
                  aria-label="مسح البحث"
                  onClick={() => {
                    setQuery('');
                    setSearchHits(null);
                  }}
                  className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-content-muted hover:text-content"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
              <button
                type="button"
                aria-label="عرض شبكي"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg transition-colors ${
                  viewMode === 'grid' ? 'bg-gold text-brand-on' : 'text-content-muted hover:text-content'
                }`}
              >
                <Grid className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="عرض قائمة"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg transition-colors ${
                  viewMode === 'list' ? 'bg-gold text-brand-on' : 'text-content-muted hover:text-content'
                }`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Articles Container */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
            {loadingSections || loadingArticles ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-32 animate-pulse rounded-2xl border border-line/60 bg-nav/60 p-4"
                  >
                    <div className="mb-3 h-3 w-16 rounded bg-line/60" />
                    <div className="mb-2 h-4 w-full rounded bg-line/40" />
                    <div className="h-4 w-2/3 rounded bg-line/40" />
                  </div>
                ))}
              </div>
            ) : displayedArticles.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-3xl border border-line bg-nav/40 p-8 text-center">
                <BookOpen className="mb-3 h-10 w-10 text-content-muted" aria-hidden="true" />
                <p className="text-sm font-medium text-content-muted">
                  {query.trim()
                    ? 'لا توجد وثائق مطابقة للبحث داخل هذا القسم'
                    : 'لا توجد وثائق في هذا القسم حالياً'}
                </p>
                {query.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSearchHits(null);
                    }}
                    className="mt-4 min-h-[40px] rounded-xl border border-gold/40 bg-gold/10 px-4 text-xs font-bold text-gold hover:bg-gold hover:text-brand-on"
                  >
                    مسح كلمة البحث
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {displayedArticles.map((art) => {
                  const saved = isBookmarked(art.id);
                  return (
                    <div
                      key={art.id}
                      onClick={() => setPreviewArticleId(art.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewArticleId(art.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className="group flex min-h-[132px] cursor-pointer flex-col justify-between rounded-2xl border border-line bg-nav/70 p-4 text-right transition-all hover:border-gold/60 hover:bg-card hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                    >
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] font-bold text-gold">
                            <FileText className="h-3 w-3" aria-hidden="true" />
                            #{art.id}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={saved ? `إزالة ${art.title} من المفضلة` : `حفظ ${art.title} في المفضلة`}
                              aria-pressed={saved}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleBookmark({
                                  id: art.id,
                                  title: art.title,
                                  sectionTitle: selectedSection?.title,
                                  sectionCode: selectedSection?.code,
                                  bookName: art.book,
                                  chapterNum: art.ch,
                                });
                              }}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                saved
                                  ? 'border-gold bg-gold/20 text-gold'
                                  : 'border-line bg-canvas text-content-muted hover:border-gold/50 hover:text-gold'
                              }`}
                            >
                              <Star className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                            </button>
                            <Link
                              href={`/bible/reader/${art.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onClose();
                              }}
                              aria-label={`فتح ${art.title} في صفحة كاملة`}
                              title="فتح في صفحة كاملة"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-content-muted transition-colors hover:border-gold/50 hover:text-gold"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                        <h3 className="line-clamp-2 text-sm font-bold leading-relaxed text-content transition-colors group-hover:text-gold">
                          {art.title}
                        </h3>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-line/60 pt-2 text-[11px]">
                        <span className="truncate text-content-muted">
                          {art.book
                            ? `${art.book}${art.ch && art.ch > 0 ? ` • إصحاح ${art.ch}` : ''}`
                            : 'معاينة فورية'}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-gold">
                          <span>قراءة</span>
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {displayedArticles.map((art) => {
                  const saved = isBookmarked(art.id);
                  return (
                    <div
                      key={art.id}
                      onClick={() => setPreviewArticleId(art.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewArticleId(art.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line bg-nav/70 p-3.5 text-right transition-all hover:border-gold/60 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="shrink-0 rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-bold text-gold">
                          #{art.id}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-bold text-content group-hover:text-gold">
                            {art.title}
                          </h3>
                          {art.book && (
                            <p className="text-[11px] text-content-muted">
                              {art.book}
                              {art.ch && art.ch > 0 ? ` — إصحاح ${art.ch}` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                          aria-pressed={saved}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBookmark({
                              id: art.id,
                              title: art.title,
                              sectionTitle: selectedSection?.title,
                              sectionCode: selectedSection?.code,
                              bookName: art.book,
                              chapterNum: art.ch,
                            });
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                            saved
                              ? 'border-gold bg-gold/20 text-gold'
                              : 'border-line bg-canvas text-content-muted hover:text-gold'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                        <Link
                          href={`/bible/reader/${art.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClose();
                          }}
                          aria-label={`فتح ${art.title} في صفحة كاملة`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-content-muted hover:border-gold/50 hover:text-gold"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Pagination */}
          {searchHits === null && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-nav/95 px-4 py-2.5 sm:px-6 shrink-0">
              <span className="text-xs text-content-muted">
                إجمالي: <strong className="text-gold">{totalArticles.toLocaleString('ar-EG')}</strong> وثيقة
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1 || loadingArticles}
                  onClick={() => handlePageChange(currentPage - 1)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary hover:border-gold/50 hover:text-gold disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  <span>السابق</span>
                </button>
                {pageNumbers.map((p, idx) => (
                  <span key={p} className="inline-flex items-center gap-1.5">
                    {idx > 0 && pageNumbers[idx - 1] < p - 1 && (
                      <span className="px-1 text-xs text-content-muted">…</span>
                    )}
                    <button
                      type="button"
                      aria-current={p === currentPage ? 'page' : undefined}
                      onClick={() => handlePageChange(p)}
                      className={`min-h-[38px] min-w-[38px] rounded-xl px-2 text-xs font-bold transition-colors ${
                        p === currentPage
                          ? 'bg-gold text-brand-on'
                          : 'border border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-gold'
                      }`}
                    >
                      {p}
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  disabled={currentPage >= totalPages || loadingArticles}
                  onClick={() => handlePageChange(currentPage + 1)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary hover:border-gold/50 hover:text-gold disabled:opacity-40"
                >
                  <span>التالي</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ArticleQuickModal
        articleId={previewArticleId}
        isOpen={previewArticleId !== null}
        onClose={() => setPreviewArticleId(null)}
        onOpenSection={(code) => {
          setPreviewArticleId(null);
          const match = sections.find((s) => s.code === code);
          if (match) handleSelectSection(match);
        }}
      />
    </>
  );
}
