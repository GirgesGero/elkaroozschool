'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Layers,
  Link2,
  List,
  Loader2,
  Search,
  SlidersHorizontal,
  Star,
  Type,
  X,
} from 'lucide-react';
import {
  getBibleArticle,
  getBibleSectionArticles,
  type BibleArticle,
  type BibleSectionArticleSummary,
} from '@/lib/api/bible';
import {
  parseArticleCardTitle,
  sanitizeAndPrepareArticle,
} from '@/lib/bible/article-format';
import { useBibleLibrary } from '@/lib/bible/bookmarks-storage';
import {
  BIBLE_READING_THEME_OPTIONS,
  EnsureBibleReadingPreferences,
  FONT_FAMILY_MAP,
  useBibleReadingPreferences,
  type BibleFontFamily,
  type BibleLineHeight,
} from '@/lib/bible/reading-preferences';
import ArticleImageLightboxModal from '@/components/Bible/ArticleImageLightboxModal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import '@/styles/bible-article.css';

export interface ArticleQuickModalProps {
  articleId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateArticle?: (nextArticleId: number) => void;
  onOpenSection?: (sectionCode: string) => void;
  backLabel?: string;
}

const FONT_KEYS: readonly BibleFontFamily[] = ['cairo', 'tajawal', 'naskh', 'amiri'];
const LINE_HEIGHT_CYCLE: readonly BibleLineHeight[] = [1.6, 1.9, 2.2, 2.5];

const sectionItemsCache = new Map<number, BibleSectionArticleSummary[]>();

function ArticleQuickModalInner({
  articleId,
  isOpen,
  onClose,
  onNavigateArticle,
  onOpenSection,
  backLabel = 'إغلاق المعاينة',
}: ArticleQuickModalProps) {
  const open = isOpen && articleId !== null;
  const containerRef = useFocusTrap(open, onClose, undefined, { lockScroll: true });
  const scrollRef = useRef<HTMLDivElement>(null);
  const reqSeqRef = useRef(0);
  const sectionReqSeqRef = useRef(0);
  const tocRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  const [currentId, setCurrentId] = useState<number | null>(articleId);
  const [article, setArticle] = useState<BibleArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string | null; alt?: string }>({ src: null });

  // Smart Bottom Navigation state
  const [sectionItems, setSectionItems] = useState<BibleSectionArticleSummary[]>([]);
  const [loadingSectionItems, setLoadingSectionItems] = useState(false);
  const [smartNavOpen, setSmartNavOpen] = useState(false);
  const [smartNavQuery, setSmartNavQuery] = useState('');

  const {
    preferences,
    increaseFontSize,
    decreaseFontSize,
    setFontFamily,
    setLineHeight,
    setReadingTheme,
  } = useBibleReadingPreferences();
  const { isBookmarked, toggleBookmark, recordHistory } = useBibleLibrary();

  useEffect(() => {
    setCurrentId(articleId);
  }, [articleId, isOpen]);

  useEffect(() => {
    if (!open || currentId === null) {
      setArticle(null);
      setError(null);
      setLoading(false);
      setTocOpen(false);
      setSettingsOpen(false);
      setSmartNavOpen(false);
      setSmartNavQuery('');
      setLightbox({ src: null });
      return;
    }

    if (currentId <= 1) {
      setArticle(null);
      setError('المقال المطلوب غير متاح في الموسوعة');
      setLoading(false);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    setTocOpen(false);
    setSettingsOpen(false);
    setSmartNavOpen(false);
    setScrollProgress(0);

    getBibleArticle({ id: currentId })
      .then((data) => {
        if (seq !== reqSeqRef.current) return;
        if (
          !data ||
          data.id === 1 ||
          /avatony/i.test(data.title || '') ||
          /avatony/i.test(data.slug || '')
        ) {
          setArticle(null);
          setError('المقال المطلوب غير متاح في الموسوعة');
          return;
        }
        setArticle(data);
        recordHistory({
          id: data.id,
          title: data.title,
          sectionTitle: data.section_title,
          sectionCode: data.section_code,
          bookName: data.book_name,
          chapterNum: data.chapter_num,
        });
        if (scrollRef.current) {
          scrollRef.current.scrollTop = 0;
        }
      })
      .catch((err: unknown) => {
        if (seq !== reqSeqRef.current) return;
        setArticle(null);
        setError(err instanceof Error ? err.message : 'تعذر تحميل المقال من الموسوعة');
      })
      .finally(() => {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      });
  }, [open, currentId, recordHistory]);

  // Load sibling articles of the current section for Smart Bottom Navigation
  useEffect(() => {
    const secId = article?.section_id;
    if (!open || !secId) {
      setSectionItems([]);
      setLoadingSectionItems(false);
      return;
    }

    const cached = sectionItemsCache.get(secId);
    if (cached && cached.length > 0) {
      setSectionItems(cached);
      setLoadingSectionItems(false);
      return;
    }

    const seq = ++sectionReqSeqRef.current;
    setLoadingSectionItems(true);
    getBibleSectionArticles(secId, 1, 20000)
      .then((res) => {
        if (seq !== sectionReqSeqRef.current) return;
        const items = res.items || [];
        if (items.length > 0) {
          sectionItemsCache.set(secId, items);
        }
        setSectionItems(items);
      })
      .catch(() => {
        if (seq !== sectionReqSeqRef.current) return;
        setSectionItems([]);
      })
      .finally(() => {
        if (seq === sectionReqSeqRef.current) {
          setLoadingSectionItems(false);
        }
      });
  }, [open, article?.section_id]);

  useEffect(() => {
    if (!tocOpen && !settingsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (tocOpen && tocRef.current && !tocRef.current.contains(target)) {
        setTocOpen(false);
      }
      if (settingsOpen && settingsRef.current && !settingsRef.current.contains(target)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [tocOpen, settingsOpen]);

  const prepared = useMemo(() => {
    if (!article) return null;
    return sanitizeAndPrepareArticle(article.content || '', article.title, article.slug);
  }, [article]);

  const parsedTitle = useMemo(
    () => parseArticleCardTitle(article?.title || ''),
    [article?.title]
  );

  const currentIndex = useMemo(() => {
    if (!article || sectionItems.length === 0) return -1;
    return sectionItems.findIndex((it) => it.id === article.id);
  }, [article, sectionItems]);

  const prevSummary = useMemo<BibleSectionArticleSummary | null>(() => {
    if (!article) return null;
    if (article.prev_id && article.prev_id > 1) {
      return (
        sectionItems.find((it) => it.id === article.prev_id) ?? {
          id: article.prev_id,
          slug: '',
          title: `مقال #${article.prev_id}`,
        }
      );
    }
    if (currentIndex > 0) {
      const candidate = sectionItems[currentIndex - 1];
      if (candidate && candidate.id > 1) return candidate;
    }
    return null;
  }, [article, sectionItems, currentIndex]);

  const nextSummary = useMemo<BibleSectionArticleSummary | null>(() => {
    if (!article) return null;
    if (article.next_id && article.next_id > 1) {
      return (
        sectionItems.find((it) => it.id === article.next_id) ?? {
          id: article.next_id,
          slug: '',
          title: `مقال #${article.next_id}`,
        }
      );
    }
    if (currentIndex >= 0 && currentIndex < sectionItems.length - 1) {
      const candidate = sectionItems[currentIndex + 1];
      if (candidate && candidate.id > 1) return candidate;
    }
    return null;
  }, [article, sectionItems, currentIndex]);

  // Multi-part series detection (e.g. all parts of "إبراهيم 2 — ...")
  const seriesParts = useMemo(() => {
    if (!article || !parsedTitle.partLabel || sectionItems.length === 0) return [];
    const targetMain = parsedTitle.mainTitle;
    return sectionItems
      .map((item) => ({ item, parsed: parseArticleCardTitle(item.title) }))
      .filter((entry) => entry.parsed.mainTitle === targetMain);
  }, [article, parsedTitle, sectionItems]);

  const filteredSmartItems = useMemo(() => {
    const q = smartNavQuery.trim().toLowerCase();
    if (!q) {
      if (sectionItems.length <= 120) return sectionItems;
      const start = Math.max(0, currentIndex - 30);
      const end = Math.min(sectionItems.length, start + 120);
      return sectionItems.slice(start, end);
    }
    return sectionItems
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          (it.book && it.book.toLowerCase().includes(q)) ||
          String(it.id).includes(q)
      )
      .slice(0, 80);
  }, [sectionItems, smartNavQuery, currentIndex]);

  useEffect(() => {
    if (!open || !article || lightbox.src || smartNavOpen) return;
    const onArrow = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight' && prevSummary && prevSummary.id > 1) {
        e.preventDefault();
        setCurrentId(prevSummary.id);
        onNavigateArticle?.(prevSummary.id);
      } else if (e.key === 'ArrowLeft' && nextSummary && nextSummary.id > 1) {
        e.preventDefault();
        setCurrentId(nextSummary.id);
        onNavigateArticle?.(nextSummary.id);
      }
    };
    window.addEventListener('keydown', onArrow);
    return () => window.removeEventListener('keydown', onArrow);
  }, [open, article, lightbox.src, smartNavOpen, prevSummary, nextSummary, onNavigateArticle]);

  if (!open) return null;

  const bookmarked = article ? isBookmarked(article.id) : false;

  const handleToggleBookmark = () => {
    if (!article) return;
    toggleBookmark({
      id: article.id,
      title: article.title,
      sectionTitle: article.section_title,
      sectionCode: article.section_code,
      bookName: article.book_name,
      chapterNum: article.chapter_num,
    });
  };

  const handleCopyText = () => {
    if (!article || !prepared || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const text = `${article.title}\n\n${prepared.plainText}`.trim();
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1800);
  };

  const handleCopyLink = () => {
    if (!article || typeof window === 'undefined' || !navigator.clipboard) return;
    const url = `${window.location.origin}/bible/reader/${article.id}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollProgress(100);
      return;
    }
    setScrollProgress(Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100)));
  };

  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'IMG') {
      const img = target as HTMLImageElement;
      const src = img.getAttribute('src');
      if (src) {
        e.preventDefault();
        setLightbox({ src, alt: img.getAttribute('alt') || article?.title });
      }
      return;
    }
    if (target.tagName === 'A') {
      const href = target.getAttribute('href') || '';
      if (href.startsWith('#')) {
        const id = href.slice(1);
        const anchor = scrollRef.current?.querySelector<HTMLElement>(`[id="${id}"]`);
        if (anchor) {
          e.preventDefault();
          anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }
  };

  const handleJumpToHeading = (headingId: string) => {
    const anchor = scrollRef.current?.querySelector<HTMLElement>(`[id="${headingId}"]`);
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTocOpen(false);
  };

  const navigateAdjacent = (targetId: number) => {
    setSmartNavOpen(false);
    setSettingsOpen(false);
    setTocOpen(false);
    setSmartNavQuery('');
    setCurrentId(targetId);
    onNavigateArticle?.(targetId);
  };

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const modalContent = (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={article ? `معاينة مقال: ${article.title}` : 'معاينة المقال'}
        dir="rtl"
        onClick={onClose}
        className="bible-backdrop-animate fixed inset-0 z-[60] flex items-center justify-center bg-canvas/85 p-1 backdrop-blur-md sm:p-2 md:p-3"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bible-modal-animate relative flex h-[96dvh] w-[98vw] max-w-7xl flex-col overflow-hidden rounded-2xl border-2 border-gold/45 bg-canvas font-cairo shadow-overlay sm:h-[94dvh] sm:w-[95vw] sm:rounded-3xl lg:w-[92vw]"
        >
          {/* Reading Progress Hairline */}
          <div className="h-[3px] w-full shrink-0 bg-line/60" aria-hidden="true">
            <div
              className="h-full bg-gold transition-[width] duration-instant"
              style={{ width: `${scrollProgress}%` }}
            />
          </div>

          {/* SLIM SINGLE-ROW TOP BAR (maximizes reading screen space) */}
          <div className="relative z-30 shrink-0 border-b border-line bg-nav/95 px-2.5 py-1.5 backdrop-blur-md sm:px-4">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              {/* RTL Start: Font Size + Display Settings Popover Trigger */}
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                {/* Compact Font Size Stepper */}
                <div
                  aria-label="التحكم في حجم الخط"
                  className="inline-flex h-9 items-center gap-0.5 rounded-xl border border-line bg-canvas p-0.5"
                >
                  <button
                    type="button"
                    onClick={decreaseFontSize}
                    disabled={preferences.fontSize <= 14}
                    aria-label="تصغير الخط"
                    title="تصغير الخط"
                    className="flex h-8 min-w-[30px] items-center justify-center rounded-lg text-[11px] font-black text-content-secondary transition-colors hover:bg-card-hover hover:text-gold disabled:opacity-40"
                  >
                    A-
                  </button>
                  <span className="min-w-[30px] text-center font-mono text-[11px] font-bold text-gold">
                    {preferences.fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={increaseFontSize}
                    disabled={preferences.fontSize >= 34}
                    aria-label="تكبير الخط"
                    title="تكبير الخط"
                    className="flex h-8 min-w-[30px] items-center justify-center rounded-lg text-[11px] font-black text-content-secondary transition-colors hover:bg-card-hover hover:text-gold disabled:opacity-40"
                  >
                    A+
                  </button>
                </div>

                {/* Consolidated Settings Popover (Fonts, Colors, Line Height, Copy/Link/Full Page) */}
                <div ref={settingsRef} className="relative">
                  <button
                    type="button"
                    aria-label="إعدادات الخط واللون والخيارات"
                    aria-expanded={settingsOpen}
                    onClick={() => {
                      setSettingsOpen((v) => !v);
                      setTocOpen(false);
                      setSmartNavOpen(false);
                    }}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      settingsOpen
                        ? 'border-gold bg-gold text-brand-on shadow-sm'
                        : 'border-line bg-canvas text-content-secondary hover:border-gold/60 hover:text-gold'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">الخط واللون</span>
                  </button>

                  {settingsOpen && (
                    <div
                      data-testid="article-display-popover"
                      className="bible-drawer-animate fixed inset-x-3 top-14 z-40 space-y-3.5 rounded-2xl border border-gold/40 bg-nav p-3.5 shadow-overlay sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
                    >
                      {/* Font Family */}
                      <div className="space-y-1.5">
                        <span className="flex items-center gap-1.5 text-[11px] font-bold text-content-muted">
                          <Type className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                          <span>نوع الخط</span>
                        </span>
                        <div
                          role="group"
                          aria-label="اختيار نوع الخط"
                          className="grid grid-cols-4 gap-1"
                        >
                          {FONT_KEYS.map((fontId) => {
                            const meta = FONT_FAMILY_MAP[fontId];
                            const active = preferences.fontFamily === fontId;
                            return (
                              <button
                                key={fontId}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setFontFamily(fontId)}
                                title={meta.name}
                                className={`min-h-[36px] rounded-xl border text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'border-gold bg-gold text-brand-on shadow-sm'
                                    : 'border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-content'
                                }`}
                              >
                                {meta.shortName}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Reading Color Themes */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-content-muted">لون القراءة</span>
                          <span className="font-bold text-gold">
                            {BIBLE_READING_THEME_OPTIONS.find((t) => t.id === preferences.readingTheme)?.label}
                          </span>
                        </div>
                        <div
                          role="group"
                          aria-label="اختيار لون القراءة"
                          className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2"
                        >
                          {BIBLE_READING_THEME_OPTIONS.map((theme) => {
                            const active = preferences.readingTheme === theme.id;
                            return (
                              <button
                                key={theme.id}
                                type="button"
                                aria-label={theme.label}
                                aria-pressed={active}
                                title={`لون القراءة: ${theme.label}`}
                                onClick={() => setReadingTheme(theme.id)}
                                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                                  theme.swatchClass
                                } ${active ? 'scale-110 ring-2 ring-gold ring-offset-1 ring-offset-canvas' : 'opacity-85 hover:opacity-100'}`}
                              >
                                <span className="sr-only">{theme.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Line Height */}
                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold text-content-muted">
                          تباعد الأسطر
                        </span>
                        <div className="grid grid-cols-4 gap-1">
                          {LINE_HEIGHT_CYCLE.map((lh) => {
                            const active = preferences.lineHeight === lh;
                            return (
                              <button
                                key={lh}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setLineHeight(lh)}
                                className={`min-h-[34px] rounded-xl border font-mono text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'border-gold bg-gold/20 text-gold'
                                    : 'border-line bg-canvas text-content-secondary hover:border-gold/50 hover:text-content'
                                }`}
                              >
                                {lh}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Article Utilities */}
                      {article && (
                        <div className="grid grid-cols-3 gap-1.5 border-t border-line/70 pt-2.5">
                          <button
                            type="button"
                            onClick={handleCopyText}
                            aria-label="نسخ نص المقال"
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-line bg-canvas px-2 text-[11px] font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                          >
                            {copiedText ? (
                              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedText ? 'تم' : 'نسخ'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleCopyLink}
                            aria-label="نسخ رابط المقال"
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-line bg-canvas px-2 text-[11px] font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                          >
                            {copiedLink ? (
                              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedLink ? 'تم' : 'رابط'}</span>
                          </button>

                          <Link
                            href={`/bible/reader/${article.id}`}
                            onClick={() => {
                              setSettingsOpen(false);
                              onClose();
                            }}
                            aria-label="فتح في صفحة مستقلة"
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-line bg-canvas px-2 text-[11px] font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>كاملة</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RTL End: TOC + Bookmark + Prominent Single Close Button */}
              <div className="flex shrink-0 items-center gap-1.5">
                {prepared && prepared.headings.length >= 2 && (
                  <div ref={tocRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={tocOpen}
                      onClick={() => {
                        setTocOpen((v) => !v);
                        setSettingsOpen(false);
                        setSmartNavOpen(false);
                      }}
                      className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2 text-xs font-bold transition-colors ${
                        tocOpen
                          ? 'border-gold bg-gold text-brand-on'
                          : 'border-line bg-canvas text-content-secondary hover:border-gold/60 hover:text-gold'
                      }`}
                    >
                      <List className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only lg:not-sr-only">فهرس المقال</span>
                      <span className="rounded-md bg-nav/50 px-1 font-mono text-[10px]">
                        {prepared.headings.length}
                      </span>
                    </button>

                    {tocOpen && (
                      <div className="bible-drawer-animate fixed inset-x-3 top-14 z-40 max-h-[60dvh] overflow-y-auto rounded-2xl border border-gold/40 bg-nav p-3 shadow-overlay sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:max-h-72 sm:w-72">
                        <p className="mb-2 border-b border-line pb-1.5 text-xs font-black text-gold">
                          الانتقال السريع داخل المقال
                        </p>
                        <ul className="space-y-1">
                          {prepared.headings.map((h) => (
                            <li key={h.id}>
                              <button
                                type="button"
                                onClick={() => handleJumpToHeading(h.id)}
                                className={`w-full rounded-xl px-2.5 py-2 text-right text-xs transition-colors hover:bg-canvas hover:text-gold ${
                                  h.level === 3
                                    ? 'pr-5 text-content-secondary'
                                    : 'font-bold text-content'
                                }`}
                              >
                                {h.text}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {article && (
                  <button
                    type="button"
                    aria-pressed={bookmarked}
                    aria-label={bookmarked ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                    title={bookmarked ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}
                    onClick={handleToggleBookmark}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
                      bookmarked
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-line bg-canvas text-content-secondary hover:border-gold/60 hover:text-gold'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}

                {/* Prominent Clear X Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={backLabel}
                  title="إغلاق (Esc)"
                  className="inline-flex h-9 min-w-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-danger/45 bg-danger/15 px-2.5 font-cairo text-xs font-black text-danger shadow-sm transition-colors hover:border-danger hover:bg-danger hover:text-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger sm:px-3"
                >
                  <X className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">إغلاق</span>
                </button>
              </div>
            </div>
          </div>

          {/* MAXIMIZED READING VIEWPORT */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            data-reading-theme={preferences.readingTheme}
            className={`relative z-0 bible-modal-theme-${preferences.readingTheme} flex-1 min-h-0 overflow-y-auto px-4 py-5 transition-colors duration-quick sm:px-8 sm:py-7 lg:px-14`}
          >
            {loading ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-gold" aria-hidden="true" />
                <p className="text-sm font-medium opacity-75">جاري فتح الوثيقة من الموسوعة...</p>
              </div>
            ) : error || !article || !prepared ? (
              <div className="mx-auto my-12 max-w-md rounded-3xl border border-line bg-nav/60 p-8 text-center">
                <BookOpen className="mx-auto mb-3 h-10 w-10 text-content-muted" aria-hidden="true" />
                <h3 className="mb-1 text-base font-bold text-content">تعذر عرض الوثيقة</h3>
                <p className="text-xs text-content-muted">
                  {error || 'المقال المطلوب غير متاح في الموسوعة'}
                </p>
              </div>
            ) : (
              <article className="bible-article bible-modal-prose">
                <header className="mb-6 border-b border-line/70 pb-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2 font-cairo text-[11px]">
                    {article.section_code && onOpenSection ? (
                      <button
                        type="button"
                        onClick={() => onOpenSection(article.section_code!)}
                        className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{article.section_title || 'القسم'}</span>
                      </button>
                    ) : article.section_title ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-gold/35 bg-gold/10 px-3 py-1 font-bold text-gold">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{article.section_title}</span>
                      </span>
                    ) : null}

                    {parsedTitle.partLabel && (
                      <span className="rounded-full border border-gold/40 bg-gold/20 px-3 py-1 font-bold text-gold">
                        {parsedTitle.partLabel}
                      </span>
                    )}

                    <span className="rounded-full border border-line/70 px-2.5 py-0.5 font-mono font-bold opacity-80">
                      #{article.id}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-full border border-line/70 px-2.5 py-0.5 font-semibold opacity-80">
                      <Clock className="h-3 w-3 text-gold" aria-hidden="true" />
                      <span>~{prepared.readingMinutes} د قراءة</span>
                    </span>

                    {article.book_name && (
                      <span className="rounded-full border border-line/70 px-2.5 py-0.5 font-semibold opacity-85">
                        {article.book_name}
                        {article.chapter_num > 0 ? ` — الإصحاح ${article.chapter_num}` : ''}
                      </span>
                    )}

                    {article.author && (
                      <span className="opacity-75">المؤلف: {article.author}</span>
                    )}
                  </div>

                  <h1 className="bible-article-title !m-0 !border-none !p-0 font-editorial text-2xl font-bold leading-[1.45] text-content sm:text-3xl md:text-4xl">
                    {parsedTitle.mainTitle}
                  </h1>

                  {article.subtitle && (
                    <p className="mt-2.5 text-sm leading-relaxed opacity-85 sm:text-base">
                      {article.subtitle}
                    </p>
                  )}
                </header>

                <div
                  onClick={handleContentClick}
                  className="article-content bible-article-body"
                  dangerouslySetInnerHTML={{ __html: prepared.html }}
                />
              </article>
            )}
          </div>

          {/* PINNED BOTTOM-EDGE SMART NAVIGATION BAR */}
          <div className="relative z-20 shrink-0 border-t-2 border-gold/30 bg-nav/95 px-2.5 py-1.5 pb-safe backdrop-blur-md sm:px-5 sm:py-2">
            {/* Upward Smart Section & Series Jump Drawer */}
            {smartNavOpen && (
              <div
                data-testid="smart-nav-drawer"
                className="bible-drawer-animate absolute inset-x-0 bottom-full z-40 flex max-h-[54dvh] flex-col overflow-hidden border-t-2 border-gold/45 bg-nav shadow-overlay"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 shrink-0">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-gold" aria-hidden="true" />
                    <span className="text-xs font-black text-content">
                      التنقل الذكي داخل {article?.section_title || 'القسم'}
                    </span>
                    {sectionItems.length > 0 && (
                      <span className="rounded-full bg-gold/15 px-2 py-0.5 font-mono text-[10px] font-bold text-gold">
                        {sectionItems.length.toLocaleString('ar-EG')} مقال
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="إغلاق قائمة التنقل الذكي"
                    onClick={() => setSmartNavOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-content-muted hover:text-content"
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Multi-part Series Switcher */}
                {seriesParts.length > 1 && (
                  <div className="border-b border-line/70 bg-card/60 px-4 py-2.5 shrink-0">
                    <span className="mb-1.5 block text-[11px] font-bold text-gold">
                      أجزاء هذا الموضوع ({seriesParts.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {seriesParts.map(({ item, parsed }) => {
                        const isActive = item.id === article?.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-current={isActive ? 'true' : undefined}
                            onClick={() => navigateAdjacent(item.id)}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              isActive
                                ? 'bg-gold text-brand-on shadow-sm'
                                : 'border border-gold/30 bg-canvas text-content hover:border-gold hover:text-gold'
                            }`}
                          >
                            {parsed.partLabel || `#${item.id}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Search Input inside Smart Nav */}
                <div className="border-b border-line/60 px-4 py-2 shrink-0">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={smartNavQuery}
                      onChange={(e) => setSmartNavQuery(e.target.value)}
                      placeholder={`ابحث للقفز الفوري داخل ${article?.section_title || 'هذا القسم'}...`}
                      aria-label="ابحث للانتقال الذكي داخل القسم"
                      className="w-full rounded-xl border border-line bg-canvas py-2 pl-3 pr-9 text-xs text-content placeholder:text-content-muted focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Scrollable Section Items */}
                <div className="flex-1 min-h-0 overflow-y-auto p-3">
                  {loadingSectionItems ? (
                    <div className="py-8 text-center">
                      <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold" aria-hidden="true" />
                    </div>
                  ) : filteredSmartItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-content-muted">
                      لا توجد مقالات مطابقة داخل هذا القسم
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {filteredSmartItems.map((it) => {
                        const isCurrent = it.id === article?.id;
                        const p = parseArticleCardTitle(it.title);
                        return (
                          <button
                            key={it.id}
                            type="button"
                            aria-current={isCurrent ? 'true' : undefined}
                            onClick={() => navigateAdjacent(it.id)}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition-colors ${
                              isCurrent
                                ? 'border-gold bg-gold/20 font-black text-gold'
                                : 'border-line bg-canvas/80 text-content hover:border-gold/60 hover:text-gold'
                            }`}
                          >
                            <span className="min-w-0 flex-1 truncate">
                              {p.mainTitle}
                              {p.partLabel ? ` • ${p.partLabel}` : ''}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] opacity-70">
                              #{it.id}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Main Flush Bottom Navigation Controls */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
              {/* Previous Article (Right in RTL) */}
              <div className="flex justify-start">
                {prevSummary ? (
                  <button
                    type="button"
                    onClick={() => navigateAdjacent(prevSummary.id)}
                    aria-label={`المقال السابق: ${prevSummary.title}`}
                    className="group flex min-h-[46px] max-w-full items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-1.5 text-right transition-colors hover:border-gold/60 hover:bg-card"
                  >
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-gold transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-[10px] font-bold text-content-muted whitespace-nowrap">
                        <span className="sm:hidden">السابق</span>
                        <span className="hidden sm:inline">المقال السابق</span>
                      </span>
                      <span className="hidden truncate text-xs font-extrabold text-content group-hover:text-gold sm:block">
                        {prevSummary.title}
                      </span>
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] text-content-muted opacity-50">—</span>
                )}
              </div>

              {/* Center Smart Position & Drawer Toggle */}
              <div className="flex items-center gap-1.5">
                {scrollProgress > 12 && (
                  <button
                    type="button"
                    onClick={scrollToTop}
                    aria-label="العودة لأعلى المقال"
                    title="أعلى المقال"
                    className="hidden h-[46px] w-[42px] items-center justify-center rounded-2xl border border-line bg-canvas text-gold transition-colors hover:border-gold hover:bg-gold/15 sm:flex"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  aria-expanded={smartNavOpen}
                  onClick={() => setSmartNavOpen((v) => !v)}
                  className={`flex min-h-[46px] items-center gap-2 rounded-2xl border px-3.5 text-xs font-bold transition-colors ${
                    smartNavOpen
                      ? 'border-gold bg-gold text-brand-on shadow-gold'
                      : 'border-gold/45 bg-gold/10 text-gold hover:bg-gold/20'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">
                    {currentIndex >= 0 && sectionItems.length > 0
                      ? `${(currentIndex + 1).toLocaleString('ar-EG')} من ${sectionItems.length.toLocaleString('ar-EG')}`
                      : article
                      ? `#${article.id}`
                      : 'التنقل الذكي'}
                  </span>
                  <span className="hidden rounded-md bg-canvas/30 px-1.5 py-0.5 font-mono text-[10px] sm:inline-block">
                    {Math.round(scrollProgress)}%
                  </span>
                  <ChevronUp
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      smartNavOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {/* Next Article (Left in RTL) */}
              <div className="flex justify-end">
                {nextSummary ? (
                  <button
                    type="button"
                    onClick={() => navigateAdjacent(nextSummary.id)}
                    aria-label={`المقال التالي: ${nextSummary.title}`}
                    className="group flex min-h-[46px] max-w-full items-center gap-2 rounded-2xl bg-gold px-3.5 py-1.5 text-left text-brand-on shadow-gold transition-colors hover:bg-warning"
                  >
                    <span className="min-w-0 text-left">
                      <span className="block text-[10px] font-bold opacity-80 whitespace-nowrap">
                        <span className="sm:hidden">التالي</span>
                        <span className="hidden sm:inline">المقال التالي</span>
                      </span>
                      <span className="hidden truncate text-xs font-black sm:block">
                        {nextSummary.title}
                      </span>
                    </span>
                    <ArrowLeft
                      className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <span className="text-[11px] text-content-muted opacity-50">—</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ArticleImageLightboxModal
        isOpen={Boolean(lightbox.src)}
        src={lightbox.src}
        alt={lightbox.alt}
        onClose={() => setLightbox({ src: null })}
      />
    </>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
}

export default function ArticleQuickModal(props: ArticleQuickModalProps) {
  return (
    <EnsureBibleReadingPreferences>
      <ArticleQuickModalInner {...props} />
    </EnsureBibleReadingPreferences>
  );
}
