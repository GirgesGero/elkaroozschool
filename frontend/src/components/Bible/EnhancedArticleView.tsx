'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { List, X } from 'lucide-react';
import BibleReadingToolbar from '@/components/Bible/BibleReadingToolbar';
import ArticleImageLightboxModal from '@/components/Bible/ArticleImageLightboxModal';
import { injectHeadingIdsAndExtractToc } from '@/lib/bible/article-format';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import '../../styles/bible-article.css';

interface EnhancedArticleViewProps {
  title: string;
  content: string;
  hasToc?: boolean;
  sectionCode?: string;
}

export default function EnhancedArticleView({
  title,
  content,
  hasToc = false,
  sectionCode,
}: EnhancedArticleViewProps) {
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [readingProgress, setReadingProgress] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string | null; alt?: string }>({ src: null });
  const articleRef = useRef<HTMLDivElement>(null);
  const tocModalRef = useFocusTrap(tocOpen, () => setTocOpen(false));

  const { html: preparedHtml, headings } = useMemo(
    () => injectHeadingIdsAndExtractToc(content),
    [content]
  );

  // مراقبة التمرير لزر "رجوع للأعلى" ومؤشر التقدم
  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 400);

      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY;
      const trackLength = documentHeight - windowHeight;
      const progress = trackLength > 0 ? (scrollTop / trackLength) * 100 : 100;
      setReadingProgress(Math.min(100, Math.max(0, progress)));
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // تمرير سلس عند النقر على روابط TOC
  useEffect(() => {
    const handleAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'A' && target.getAttribute('href')?.startsWith('#')) {
        e.preventDefault();
        const id = target.getAttribute('href')?.slice(1);
        if (id) {
          const element = document.getElementById(id);
          if (element) {
            element.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
            window.history.pushState(null, '', `#${id}`);
          }
        }
      }
    };

    document.addEventListener('click', handleAnchorClick);
    return () => document.removeEventListener('click', handleAnchorClick);
  }, []);

  // التمرير إلى القسم من URL عند التحميل
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) {
      setTimeout(() => {
        const element = document.getElementById(hash);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
    }
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  const handleJumpToHeading = (id: string) => {
    setTocOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.pushState(null, '', `#${id}`);
    }
  };

  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'IMG') {
      const img = target as HTMLImageElement;
      const src = img.getAttribute('src');
      if (src) {
        e.preventDefault();
        setLightbox({ src, alt: img.getAttribute('alt') || title });
      }
    }
  };

  return (
    <>
      {/* مؤشر تقدم القراءة */}
      <div
        className="reading-progress"
        role="progressbar"
        aria-valuenow={Math.round(readingProgress)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="reading-progress-bar"
          style={{ width: `${readingProgress}%` }}
        />
      </div>

      {/* المحتوى */}
      <div className={hasToc ? 'bible-article-container' : ''}>
        <article
          ref={articleRef}
          className="bible-article"
          itemScope
          itemType="https://schema.org/Article"
        >
          {/* العنوان وشريط أدوات القراءة */}
          <header className="mb-8 pb-6 border-b border-line/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                {sectionCode && (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-nav/80 border border-line text-xs font-bold text-gold w-fit">
                    <span>📚 {sectionCode}</span>
                  </div>
                )}
                {headings.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setTocOpen(true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-bold text-gold transition-colors hover:bg-gold hover:text-brand-on"
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>فهرس المحتويات ({headings.length})</span>
                  </button>
                )}
              </div>
              <BibleReadingToolbar variant="inline" />
            </div>

            <h1
              className="text-2xl sm:text-3xl md:text-4xl font-black text-content leading-tight"
              style={{
                fontFamily: 'var(--bible-font-family)',
              }}
              itemProp="headline"
            >
              {title}
            </h1>
          </header>

          {/* المحتوى المعالج */}
          <div
            onClick={handleContentClick}
            className="article-content"
            itemProp="articleBody"
            dangerouslySetInnerHTML={{ __html: preparedHtml }}
          />

          {/* معلومات Schema.org */}
          <meta itemProp="inLanguage" content="ar" />
          <meta itemProp="datePublished" content={new Date().toISOString()} />
        </article>
      </div>

      {/* Floating TOC Jump Button when scrolled */}
      {showBackToTop && headings.length >= 2 && (
        <button
          type="button"
          onClick={() => setTocOpen(true)}
          aria-label="فتح فهرس المحتويات"
          title="فهرس المحتويات"
          className="fixed bottom-20 left-4 z-[99] flex min-h-[44px] items-center gap-1.5 rounded-full border border-gold/50 bg-nav/95 px-3.5 text-xs font-bold text-gold shadow-overlay backdrop-blur-md transition-colors hover:bg-gold hover:text-brand-on sm:bottom-24 sm:left-8"
        >
          <List className="h-4 w-4" aria-hidden="true" />
          <span>الفهرس</span>
        </button>
      )}

      {/* زر رجوع للأعلى */}
      <button
        className={`back-to-top ${showBackToTop ? 'visible' : ''}`}
        onClick={scrollToTop}
        aria-label="رجوع للأعلى"
        title="رجوع للأعلى"
      >
        ⬆️
      </button>

      {/* TOC Jump Modal */}
      {tocOpen && (
        <div
          ref={tocModalRef}
          role="dialog"
          aria-modal="true"
          aria-label="فهرس محتويات المقال"
          dir="rtl"
          onClick={() => setTocOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-gold/40 bg-nav shadow-overlay"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5 shrink-0">
              <div className="flex items-center gap-2">
                <List className="h-4 w-4 text-gold" aria-hidden="true" />
                <h2 className="text-sm font-black text-content">فهرس المحتويات ({headings.length})</h2>
              </div>
              <button
                type="button"
                aria-label="إغلاق الفهرس"
                onClick={() => setTocOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted hover:text-content"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="flex-1 min-h-0 space-y-1 overflow-y-auto p-3">
              {headings.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => handleJumpToHeading(h.id)}
                    className={`w-full rounded-xl px-3 py-2.5 text-right text-xs transition-colors hover:bg-canvas hover:text-gold ${
                      h.level === 3 ? 'pr-6 text-content-secondary' : 'font-bold text-content'
                    }`}
                  >
                    {h.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <ArticleImageLightboxModal
        isOpen={Boolean(lightbox.src)}
        src={lightbox.src}
        alt={lightbox.alt}
        onClose={() => setLightbox({ src: null })}
      />
    </>
  );
}
