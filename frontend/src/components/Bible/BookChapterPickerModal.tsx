'use client';

import { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronRight, Search, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface PickerBibleBook {
  id: number;
  testament_id: number;
  code: string;
  name_ar: string;
  chapters_count: number;
}

export interface BookChapterPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  books: PickerBibleBook[];
  selectedBookId: number;
  selectedChapter: number;
  onSelectBookChapter: (bookId: number, testamentId: number, chapter: number) => void;
}

function formatBookLabel(name?: string): string {
  if (!name) return '';
  const trimmed = name.trim().replace(/^(?:سفر\s+)+/, 'سفر ');
  if (/^(سفر|إنجيل|انجيل|رسالة|أعمال|اعمال|رؤيا)(\s|$)/.test(trimmed)) {
    return trimmed;
  }
  return `سفر ${trimmed}`;
}

export default function BookChapterPickerModal({
  isOpen,
  onClose,
  books,
  selectedBookId,
  selectedChapter,
  onSelectBookChapter,
}: BookChapterPickerModalProps) {
  const containerRef = useFocusTrap(isOpen, onClose, undefined, { lockScroll: true });
  const [testamentFilter, setTestamentFilter] = useState<'all' | 1 | 2>('all');
  const [bookQuery, setBookQuery] = useState('');
  const [activeBookId, setActiveBookId] = useState<number>(selectedBookId);
  const [mobileStep, setMobileStep] = useState<'books' | 'chapters'>('books');

  useEffect(() => {
    if (isOpen) {
      setActiveBookId(selectedBookId);
      setBookQuery('');
      setTestamentFilter('all');
      setMobileStep('books');
    }
  }, [isOpen, selectedBookId]);

  const filteredBooks = useMemo(() => {
    const q = bookQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (testamentFilter !== 'all' && b.testament_id !== testamentFilter) return false;
      if (!q) return true;
      return (
        b.name_ar.toLowerCase().includes(q) ||
        formatBookLabel(b.name_ar).toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q)
      );
    });
  }, [books, testamentFilter, bookQuery]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? filteredBooks[0] ?? books[0] ?? null,
    [books, activeBookId, filteredBooks]
  );

  if (!isOpen) return null;

  const chapters = activeBook
    ? Array.from({ length: Math.max(1, activeBook.chapters_count || 1) }, (_, i) => i + 1)
    : [];

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="اختيار السفر والإصحاح"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 p-2 backdrop-blur-md sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-gold/40 bg-canvas shadow-overlay sm:h-[84dvh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-nav/95 px-4 py-3.5 sm:px-6 shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-gold/35 bg-gold/15 text-gold">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-black text-content">شبكة الأسفار والإصحاحات</h2>
              <p className="text-xs text-content-muted">اختر السفر ثم اضغط رقم الإصحاح للانتقال الفوري</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق اختيار السفر"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/60 hover:text-content"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line/70 bg-card/60 px-4 py-3 sm:px-6 shrink-0">
          <div className="flex rounded-xl border border-line bg-canvas p-1">
            {[
              { id: 'all' as const, label: 'الكل' },
              { id: 1 as const, label: 'العهد القديم' },
              { id: 2 as const, label: 'العهد الجديد' },
            ].map((item) => {
              const active = testamentFilter === item.id;
              return (
                <button
                  key={String(item.id)}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTestamentFilter(item.id)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition-colors ${
                    active ? 'bg-gold text-brand-on' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[180px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
            />
            <input
              type="search"
              value={bookQuery}
              onChange={(e) => setBookQuery(e.target.value)}
              placeholder="ابحث باسم السفر..."
              aria-label="ابحث باسم السفر"
              className="w-full rounded-xl border border-line bg-canvas py-2 pl-4 pr-9 text-base text-content placeholder:text-content-muted focus:border-gold focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* Split Content */}
        <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-12">
          {/* Books List */}
          <div
            className={`min-h-0 overflow-y-auto border-l border-line/70 p-3 sm:p-4 md:col-span-5 ${
              mobileStep === 'chapters' ? 'hidden md:block' : 'block'
            }`}
          >
            {filteredBooks.length === 0 ? (
              <p className="py-12 text-center text-xs text-content-muted">لا توجد أسفار مطابقة لبحثك</p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
                {filteredBooks.map((book) => {
                  const isActive = activeBook?.id === book.id;
                  return (
                    <button
                      key={book.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setActiveBookId(book.id);
                        setMobileStep('chapters');
                      }}
                      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-bold transition-colors ${
                        isActive
                          ? 'border-gold bg-gold/15 text-gold'
                          : 'border-line bg-nav/60 text-content hover:border-gold/50 hover:bg-card'
                      }`}
                    >
                      <span className="truncate">{formatBookLabel(book.name_ar)}</span>
                      <span className="shrink-0 rounded-md bg-canvas px-2 py-0.5 font-mono text-[10px] text-content-muted">
                        {book.chapters_count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Chapters Grid */}
          <div
            className={`min-h-0 overflow-y-auto p-4 sm:p-5 md:col-span-7 ${
              mobileStep === 'books' ? 'hidden md:block' : 'block'
            }`}
          >
            {activeBook ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <h3 className="text-base font-black text-content">
                      {formatBookLabel(activeBook.name_ar)}
                    </h3>
                    <p className="text-xs text-content-muted">
                      {activeBook.testament_id === 1 ? 'العهد القديم' : 'العهد الجديد'} •{' '}
                      {activeBook.chapters_count} إصحاحاً
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileStep('books')}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-line bg-nav px-3 text-xs font-bold text-content-secondary md:hidden"
                  >
                    <ChevronRight className="h-4 w-4 text-gold" aria-hidden="true" />
                    <span>تغيير السفر</span>
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                  {chapters.map((ch) => {
                    const isCurrent = activeBook.id === selectedBookId && ch === selectedChapter;
                    return (
                      <button
                        key={ch}
                        type="button"
                        aria-label={`الإصحاح ${ch}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        onClick={() => {
                          onSelectBookChapter(activeBook.id, activeBook.testament_id, ch);
                          onClose();
                        }}
                        className={`flex min-h-[44px] items-center justify-center rounded-xl border font-mono text-sm font-bold transition-all ${
                          isCurrent
                            ? 'border-gold bg-gold text-brand-on shadow-gold'
                            : 'border-line bg-nav/80 text-content hover:border-gold hover:bg-gold/15 hover:text-gold'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-content-muted">اختر سفراً لعرض إصحاحاته</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
