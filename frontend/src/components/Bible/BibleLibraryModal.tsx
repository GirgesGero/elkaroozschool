'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Clock,
  ExternalLink,
  History,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useBibleLibrary } from '@/lib/bible/bookmarks-storage';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface BibleLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'bookmarks' | 'history';
}

export default function BibleLibraryModal({
  isOpen,
  onClose,
  initialTab = 'bookmarks',
}: BibleLibraryModalProps) {
  const containerRef = useFocusTrap(isOpen, onClose, undefined, { lockScroll: true });
  const { bookmarks, history, removeBookmark, clearHistory } = useBibleLibrary();

  const [tab, setTab] = useState<'bookmarks' | 'history'>(initialTab);
  const [filter, setFilter] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [previewArticleId, setPreviewArticleId] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setFilter('');
      setConfirmClearHistory(false);
    } else {
      setPreviewArticleId(null);
    }
  }, [isOpen, initialTab]);

  const activeItems = useMemo(() => {
    const source = tab === 'bookmarks' ? bookmarks : history;
    const q = filter.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.sectionTitle && item.sectionTitle.toLowerCase().includes(q)) ||
        (item.bookName && item.bookName.toLowerCase().includes(q))
    );
  }, [tab, bookmarks, history, filter]);

  if (!isOpen) return null;

  return (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label="مكتبتي — المفضلة وسجل القراءة"
        dir="rtl"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 p-2 backdrop-blur-md sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-gold/40 bg-canvas shadow-overlay sm:h-[82dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-line bg-nav/95 px-4 py-3.5 sm:px-6 shrink-0">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-gold/35 bg-gold/15 text-gold">
                <Star className="h-5 w-5 fill-current" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-black text-content">مكتبتي الخاصة</h2>
                <p className="text-xs text-content-muted">
                  المقالات المحفوظة وآخر ما قرأته داخل الموسوعة (محفوظة محلياً)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق مكتبتي"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/60 hover:text-content"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Tabs & Filter */}
          <div className="space-y-3 border-b border-line/70 bg-card/60 px-4 py-3 sm:px-6 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-xl border border-line bg-canvas p-1">
                <button
                  type="button"
                  aria-pressed={tab === 'bookmarks'}
                  onClick={() => {
                    setTab('bookmarks');
                    setConfirmClearHistory(false);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    tab === 'bookmarks'
                      ? 'bg-gold text-brand-on'
                      : 'text-content-secondary hover:text-content'
                  }`}
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>المفضلة المحفوظة ({bookmarks.length})</span>
                </button>
                <button
                  type="button"
                  aria-pressed={tab === 'history'}
                  onClick={() => setTab('history')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    tab === 'history'
                      ? 'bg-gold text-brand-on'
                      : 'text-content-secondary hover:text-content'
                  }`}
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>سجل القراءة ({history.length})</span>
                </button>
              </div>

              {tab === 'history' && history.length > 0 && (
                <div>
                  {confirmClearHistory ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clearHistory();
                          setConfirmClearHistory(false);
                        }}
                        className="min-h-[36px] rounded-xl bg-danger px-3 text-xs font-bold text-canvas"
                      >
                        تأكيد المسح
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="min-h-[36px] rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-muted transition-colors hover:border-danger/60 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>مسح السجل</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
              />
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="تصفية بالعنوان أو القسم..."
                aria-label="تصفية العناصر المحفوظة"
                className="w-full rounded-xl border border-line bg-canvas py-2 pl-4 pr-10 text-base text-content placeholder:text-content-muted focus:border-gold focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          {/* List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
            {activeItems.length === 0 ? (
              <div className="flex min-h-[200px] flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-nav/40 p-8 text-center">
                {tab === 'bookmarks' ? (
                  <Star className="mb-3 h-10 w-10 text-content-muted" aria-hidden="true" />
                ) : (
                  <Clock className="mb-3 h-10 w-10 text-content-muted" aria-hidden="true" />
                )}
                <p className="text-sm font-bold text-content-secondary">
                  {filter.trim()
                    ? 'لا توجد عناصر مطابقة للبحث'
                    : tab === 'bookmarks'
                    ? 'لم تقم بحفظ أي مقال في المفضلة بعد'
                    : 'سجل القراءة فارغ حالياً'}
                </p>
                <p className="mt-1 text-xs text-content-muted">
                  {tab === 'bookmarks'
                    ? 'اضغط على أيقونة النجمة داخل أي مقال أو بطاقة لإضافته هنا.'
                    : 'عند فتح أي مقال من الموسوعة سيظهر تلقائياً هنا للرجوع إليه بسرعة.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeItems.map((item) => (
                  <div
                    key={`${tab}-${item.id}`}
                    onClick={() => setPreviewArticleId(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPreviewArticleId(item.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line bg-nav/70 p-3.5 text-right transition-all hover:border-gold/60 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-gold">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-content group-hover:text-gold">
                          {item.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
                          <span className="font-mono text-gold">#{item.id}</span>
                          {item.sectionTitle && <span>• {item.sectionTitle}</span>}
                          {item.bookName && (
                            <span>
                              • {item.bookName}
                              {item.chapterNum && item.chapterNum > 0 ? ` (${item.chapterNum})` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {tab === 'bookmarks' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeBookmark(item.id);
                          }}
                          aria-label={`إزالة ${item.title} من المفضلة`}
                          title="إزالة من المفضلة"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-danger/60 hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      <Link
                        href={`/bible/reader/${item.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                        }}
                        aria-label={`فتح ${item.title} كصفحة كاملة`}
                        title="فتح كصفحة كاملة"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/50 hover:text-gold"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                ))}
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
