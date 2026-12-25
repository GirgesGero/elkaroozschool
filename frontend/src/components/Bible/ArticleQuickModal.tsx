'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  List,
  Loader2,
  Star,
  X,
} from 'lucide-react';
import { getBibleArticle, type BibleArticle } from '@/lib/api/bible';
import { sanitizeAndPrepareArticle } from '@/lib/bible/article-format';
import { useBibleLibrary } from '@/lib/bible/bookmarks-storage';
import { EnsureBibleReadingPreferences } from '@/lib/bible/reading-preferences';
import BibleReadingToolbar from '@/components/Bible/BibleReadingToolbar';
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
  const tocRef = useRef<HTMLDivElement>(null);

  const [currentId, setCurrentId] = useState<number | null>(articleId);
  const [article, setArticle] = useState<BibleArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string | null; alt?: string }>({ src: null });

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
    setScrollProgress(0);

    getBibleArticle({ id: currentId })
      .then((data) => {
        if (seq !== reqSeqRef.current) return;
        if (!data || data.id === 1 || /avatony/i.test(data.title || '') || /avatony/i.test(data.slug || '')) {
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

  useEffect(() => {
    if (!tocOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (tocRef.current && !tocRef.current.contains(e.target as Node)) {
        setTocOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [tocOpen]);

  useEffect(() => {
    if (!open || !article || lightbox.src) return;
    const onArrow = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight' && article.prev_id && article.prev_id > 1) {
        e.preventDefault();
        const next = article.prev_id;
        setCurrentId(next);
        onNavigateArticle?.(next);
      } else if (e.key === 'ArrowLeft' && article.next_id && article.next_id > 1) {
        e.preventDefault();
        const next = article.next_id;
        setCurrentId(next);
        onNavigateArticle?.(next);
      }
    };
    window.addEventListener('keydown', onArrow);
    return () => window.removeEventListener('keydown', onArrow);
  }, [open, article, lightbox.src, onNavigateArticle]);

  const prepared = useMemo(() => {
    if (!article) return null;
    return sanitizeAndPrepareArticle(article.content || '', article.title, article.slug);
  }, [article]);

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
    setCurrentId(targetId);
    onNavigateArticle?.(targetId);
  };

  return (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={article ? `معاينة مقال: ${article.title}` : 'معاينة المقال'}
        dir="rtl"
        onClick={onClose}
        className="fixed inset-0 z-[60] flex items-center justify-center bg-canvas/85 p-2 backdrop-blur-md sm:p-4 md:p-6"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-gold/40 bg-canvas shadow-overlay sm:h-[90dvh]"
        >
          {/* Reading Progress Hairline */}
          <div className="h-1 w-full bg-line/60 shrink-0" aria-hidden="true">
            <div
              className="h-full bg-gold transition-[width] duration-instant"
              style={{ width: `${scrollProgress}%` }}
            />
          </div>

          {/* Sticky Top Action Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-nav/95 px-3 py-2.5 sm:px-5 shrink-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {article?.section_code && onOpenSection ? (
                <button
                  type="button"
                  onClick={() => onOpenSection(article.section_code!)}
                  className="inline-flex min-h-[34px] max-w-[180px] items-center gap-1 truncate rounded-xl border border-gold/35 bg-gold/10 px-2.5 text-[11px] font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{article.section_title || 'القسم'}</span>
                </button>
              ) : article?.section_title ? (
                <span className="inline-flex min-h-[34px] max-w-[180px] items-center gap-1 truncate rounded-xl border border-line bg-canvas px-2.5 text-[11px] font-bold text-gold">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{article.section_title}</span>
                </span>
              ) : null}

              {article && (
                <span className="rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-[10px] font-bold text-content-muted">
                  #{article.id}
                </span>
              )}

              {prepared && (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 py-1 text-[10px] font-bold text-content-secondary">
                  <Clock className="h-3 w-3 text-gold" aria-hidden="true" />
                  <span>~{prepared.readingMinutes} د قراءة</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* TOC Popover */}
              {prepared && prepared.headings.length >= 2 && (
                <div ref={tocRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={tocOpen}
                    onClick={() => setTocOpen((v) => !v)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      tocOpen
                        ? 'border-gold bg-gold text-brand-on'
                        : 'border-line bg-canvas text-content-secondary hover:border-gold/60 hover:text-gold'
                    }`}
                  >
                    <List className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">فهرس المقال</span>
                    <span className="rounded-md bg-nav/40 px-1.5 text-[10px] font-mono">
                      {prepared.headings.length}
                    </span>
                  </button>

                  {tocOpen && (
                    <div className="absolute left-0 top-full z-30 mt-2 max-h-72 w-72 overflow-y-auto rounded-2xl border border-gold/40 bg-nav p-3 shadow-overlay">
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
                                h.level === 3 ? 'pr-5 text-content-secondary' : 'font-bold text-content'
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
                <>
                  <button
                    type="button"
                    aria-pressed={bookmarked}
                    aria-label={bookmarked ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                    title={bookmarked ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}
                    onClick={handleToggleBookmark}
                    className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      bookmarked
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-line bg-canvas text-content-secondary hover:border-gold/60 hover:text-gold'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">{bookmarked ? 'محفوظ' : 'حفظ'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyText}
                    aria-label="نسخ نص المقال"
                    title="نسخ النص"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                  >
                    {copiedText ? (
                      <Check className="h-4 w-4 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="نسخ رابط المقال"
                    title="نسخ الرابط"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                  >
                    {copiedLink ? (
                      <Check className="h-4 w-4 text-success" aria-hidden="true" />
                    ) : (
                      <Link2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label={backLabel}
                title={backLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/60 hover:text-content"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Reading Preferences Compact Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 bg-card/70 px-3 py-1.5 sm:px-5 shrink-0">
            <span className="text-[11px] font-medium text-content-muted">
              انقر على أي صورة أو خريطة لتكبيرها داخل عارض الصور
            </span>
            <BibleReadingToolbar variant="compact" />
          </div>

          {/* Scrollable Article Content */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6"
          >
            {loading ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-gold" aria-hidden="true" />
                <p className="text-sm font-medium text-content-muted">جاري فتح الوثيقة من الموسوعة...</p>
              </div>
            ) : error || !article || !prepared ? (
              <div className="mx-auto my-12 max-w-md rounded-3xl border border-line bg-nav/60 p-8 text-center">
                <BookOpen className="mx-auto mb-3 h-10 w-10 text-content-muted" aria-hidden="true" />
                <h3 className="mb-1 text-base font-bold text-content">تعذر عرض الوثيقة</h3>
                <p className="text-xs text-content-muted">{error || 'المقال المطلوب غير متاح في الموسوعة'}</p>
              </div>
            ) : (
              <article className="bible-article !p-0">
                <header className="mb-6 border-b border-line pb-4">
                  <h2
                    className="!mt-0 !mb-2 !border-none !pb-0 text-xl font-black text-content sm:text-2xl md:text-3xl"
                    style={{ fontFamily: 'var(--bible-font-family)' }}
                  >
                    {article.title}
                  </h2>
                  {article.subtitle && (
                    <p className="text-sm leading-relaxed text-content-secondary">{article.subtitle}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-content-muted">
                    {article.book_name && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-nav px-2.5 py-1 text-content-secondary">
                        <BookOpen className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                        <span>
                          {article.book_name}
                          {article.chapter_num > 0 ? ` — الإصحاح ${article.chapter_num}` : ''}
                        </span>
                      </span>
                    )}
                    {article.author && <span>المؤلف: {article.author}</span>}
                  </div>
                </header>

                <div
                  onClick={handleContentClick}
                  className="article-content bible-article-body"
                  dangerouslySetInnerHTML={{ __html: prepared.html }}
                />
              </article>
            )}
          </div>

          {/* Sticky Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-nav/95 px-3 py-2.5 sm:px-5 shrink-0">
            <div className="flex items-center gap-2">
              {article?.prev_id && article.prev_id > 1 && (
                <button
                  type="button"
                  onClick={() => navigateAdjacent(article.prev_id!)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                >
                  <ArrowRight className="h-4 w-4 text-gold" aria-hidden="true" />
                  <span>المقال السابق</span>
                </button>
              )}
              {article?.next_id && article.next_id > 1 && (
                <button
                  type="button"
                  onClick={() => navigateAdjacent(article.next_id!)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
                >
                  <span>المقال التالي</span>
                  <ArrowLeft className="h-4 w-4 text-gold" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {article && (
                <Link
                  href={`/bible/reader/${article.id}`}
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gold px-4 text-xs font-black text-brand-on transition-colors hover:bg-warning"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>صفحة كاملة</span>
                </Link>
              )}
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
}

export default function ArticleQuickModal(props: ArticleQuickModalProps) {
  return (
    <EnsureBibleReadingPreferences>
      <ArticleQuickModalInner {...props} />
    </EnsureBibleReadingPreferences>
  );
}
