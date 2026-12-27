import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  clearReadingHistory,
  clearRecentSearches,
  getBookmarks,
  getReadingHistory,
  getRecentSearches,
  isArticleBookmarked,
  recordArticleHistory,
  recordRecentSearch,
  toggleArticleBookmark,
} from '@/lib/bible/bookmarks-storage';
import ArticleQuickModal from '@/components/Bible/ArticleQuickModal';
import SectionExplorerModal from '@/components/Bible/SectionExplorerModal';
import BookChapterPickerModal from '@/components/Bible/BookChapterPickerModal';
import BibleSearchModal from '@/components/Bible/BibleSearchModal';
import EncyclopediaMindMap from '@/components/Bible/EncyclopediaMindMap';
import { parseArticleCardTitle } from '@/lib/bible/article-format';
import { ENCYCLOPEDIA_SECTIONS } from '@/lib/bible/encyclopedia-sections';
import type { BibleArticle, BibleCategory, BibleSection } from '@/lib/api/bible';

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const mockArticle42: BibleArticle = {
  id: 42,
  section_id: 2,
  slug: 'test-article-42',
  title: 'مقال تجريبي شامل',
  subtitle: 'ملخص فرعي للمقال',
  book_name: 'التكوين',
  chapter_num: 1,
  total_chapters: 50,
  author: 'الباحث',
  content:
    '<h2 class="doc-heading">المحور الأول</h2><p>نص الفقرة الأولى في المقال.</p><h2 class="doc-heading">المحور الثاني</h2><p>تفاصيل أخرى</p><figure><img src="/storage/bible-dataset/v2/images/sample.png" alt="خريطة توضيحية" /></figure>',
  views_count: 10,
  created_at: '2026-01-01T00:00:00Z',
  section_title: 'التفاسير',
  section_code: 'sec-02-fikry',
  prev_id: 41,
  next_id: 43,
};

const mockArticle43: BibleArticle = {
  ...mockArticle42,
  id: 43,
  slug: 'test-article-43',
  title: 'المقال التالي رقم 43',
  prev_id: 42,
  next_id: 44,
};

const mockSections: BibleSection[] = [
  {
    id: 2,
    category_id: 2,
    code: 'sec-02-fikry',
    title: 'تفسير أنطونيوس فكري',
    icon: '✝️',
    doc_count: 10,
    description: 'شروح العهدين',
    display_order: 1,
    category_title: 'التفاسير الآبائية',
    category_code: 'commentaries',
  },
  {
    id: 3,
    category_id: 2,
    code: 'sec-02-malaty',
    title: 'تفسير تادرس يعقوب ملطي',
    icon: '📖',
    doc_count: 8,
    description: 'تفاسير آبائية',
    display_order: 2,
    category_title: 'التفاسير الآبائية',
    category_code: 'commentaries',
  },
];

const mockCategories: BibleCategory[] = [
  {
    id: 2,
    code: 'commentaries',
    title: 'التفاسير الآبائية',
    subtitle: 'تفاسير الآباء والشروحات',
    icon: '✝️',
    display_order: 2,
    sections: mockSections,
  },
  {
    id: 4,
    code: 'manuscripts',
    title: 'المخطوطات',
    subtitle: 'مخطوطات قمران والبرديات',
    icon: '📜',
    display_order: 4,
    sections: [
      {
        id: 20,
        category_id: 4,
        code: 'sec-04-biblical',
        title: 'المخطوطات الكتابية',
        icon: '📜',
        doc_count: 5,
        description: '',
        display_order: 1,
      },
    ],
  },
];

vi.mock('@/lib/api/bible', () => ({
  getBibleArticle: vi.fn(async ({ id }: { id: number }) => {
    if (id === 43) return mockArticle43;
    return mockArticle42;
  }),
  getBibleSections: vi.fn(async (catCode?: string) => {
    if (catCode === 'commentaries') return mockSections;
    return mockSections;
  }),
  getBibleCategories: vi.fn(async () => mockCategories),
  getBibleStats: vi.fn(async () => ({
    total_articles: 47890,
    total_sections: 60,
    total_categories: 11,
    dataset_version: 'v2.0.0',
    daily_verse: { text: 'آية', reference: 'مزمور' },
  })),
  getBibleSectionArticles: vi.fn(async (sectionId: number) => ({
    section_id: sectionId,
    total: 2,
    page: 1,
    limit: 24,
    total_pages: 1,
    items: [
      { id: 42, slug: 'test-article-42', title: 'مقال تجريبي شامل', book: 'التكوين', ch: 1 },
      { id: 43, slug: 'test-article-43', title: 'المقال التالي رقم 43', book: 'التكوين', ch: 2 },
    ],
  })),
  searchBibleEncyclopedia: vi.fn(async (query: string) => ({
    query,
    total: 2,
    limit: 20,
    results: [
      {
        id: 42,
        section_id: 2,
        slug: 'test-article-42',
        title: 'مقال تجريبي شامل',
        section_title: 'تفسير أنطونيوس فكري',
        snippet: 'شرح تفصيلي في التفاسير',
      },
      {
        id: 99,
        section_id: 20,
        slug: 'manuscript-99',
        title: 'مخطوطة قمران',
        section_title: 'المخطوطات الكتابية',
        snippet: 'وثيقة أثرية مهمة',
      },
    ],
    items: [],
  })),
}));

function StackedTrapHarness() {
  const [bottomOpen, setBottomOpen] = React.useState(true);
  const [topOpen, setTopOpen] = React.useState(true);
  const bottomRef = useFocusTrap(bottomOpen, () => setBottomOpen(false));
  const topRef = useFocusTrap(topOpen, () => setTopOpen(false));

  return (
    <div>
      {bottomOpen && (
        <div ref={bottomRef} data-testid="bottom-modal" role="dialog">
          <button type="button">Bottom Btn</button>
        </div>
      )}
      {topOpen && (
        <div ref={topRef} data-testid="top-modal" role="dialog">
          <button type="button">Top Btn</button>
        </div>
      )}
    </div>
  );
}

describe('Encyclopedia Popup/Modal UX Suite', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearReadingHistory();
    clearRecentSearches();
    vi.clearAllMocks();
  });

  it('coordinates stacked focus traps so Escape closes only the topmost modal', () => {
    render(<StackedTrapHarness />);
    expect(screen.getByTestId('bottom-modal')).toBeInTheDocument();
    expect(screen.getByTestId('top-modal')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('top-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('bottom-modal')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('bottom-modal')).not.toBeInTheDocument();
  });

  it('persists bookmarks, reading history, and recent searches cleanly', () => {
    expect(isArticleBookmarked(42)).toBe(false);
    const added = toggleArticleBookmark({ id: 42, title: 'مقال تجريبي' });
    expect(added).toBe(true);
    expect(getBookmarks()).toHaveLength(1);
    expect(isArticleBookmarked(42)).toBe(true);

    const removed = toggleArticleBookmark({ id: 42, title: 'مقال تجريبي' });
    expect(removed).toBe(false);
    expect(getBookmarks()).toHaveLength(0);

    recordArticleHistory({ id: 42, title: 'مقال تجريبي' });
    recordArticleHistory({ id: 43, title: 'مقال 43' });
    recordArticleHistory({ id: 42, title: 'مقال تجريبي' });
    expect(getReadingHistory().map((h) => h.id)).toEqual([42, 43]);

    recordRecentSearch('الموعظة');
    recordRecentSearch('قمران');
    expect(getRecentSearches()).toEqual(['قمران', 'الموعظة']);
  });

  it('renders ArticleQuickModal with TOC jump popover, bookmark toggle, next navigation, and image lightbox', async () => {
    render(<ArticleQuickModal articleId={42} isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('مقال تجريبي شامل')).toBeInTheDocument();
    });

    // Bookmark toggle
    const bookmarkBtn = screen.getByRole('button', { name: 'حفظ في المفضلة' });
    fireEvent.click(bookmarkBtn);
    expect(isArticleBookmarked(42)).toBe(true);

    // TOC jump popover
    const tocBtn = screen.getByRole('button', { name: /فهرس المقال/i });
    fireEvent.click(tocBtn);
    const tocContainer = tocBtn.parentElement as HTMLElement;
    expect(within(tocContainer).getByRole('button', { name: 'المحور الأول' })).toBeInTheDocument();
    expect(within(tocContainer).getByRole('button', { name: 'المحور الثاني' })).toBeInTheDocument();

    // Image lightbox
    const img = screen.getByAltText('خريطة توضيحية');
    fireEvent.click(img);
    expect(screen.getByRole('dialog', { name: /معاينة الصورة/i })).toBeInTheDocument();

    // Close lightbox via Escape (quick modal stays open!)
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /معاينة الصورة/i })).not.toBeInTheDocument();
    expect(screen.getByText('مقال تجريبي شامل')).toBeInTheDocument();

    // Navigate to next article
    fireEvent.click(screen.getByRole('button', { name: /المقال التالي/i }));
    await waitFor(() => {
      expect(screen.getByText('المقال التالي رقم 43')).toBeInTheDocument();
    });
  });

  it('renders SectionExplorerModal with sub-section tabs and opens ArticleQuickModal on card click', async () => {
    render(<SectionExplorerModal isOpen={true} initialCode="commentaries" onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /تفسير أنطونيوس فكري/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /تفسير تادرس يعقوب ملطي/i })).toBeInTheDocument();
      expect(screen.getByText('مقال تجريبي شامل')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('مقال تجريبي شامل'));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /معاينة مقال: مقال تجريبي شامل/i })).toBeInTheDocument();
    });
  });

  it('filters canonical books in BookChapterPickerModal and emits selected chapter', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <BookChapterPickerModal
        isOpen={true}
        onClose={onClose}
        books={[
          { id: 1, testament_id: 1, code: 'GEN', name_ar: 'التكوين', chapters_count: 5 },
          { id: 47, testament_id: 2, code: 'MAT', name_ar: 'إنجيل متى', chapters_count: 4 },
        ]}
        selectedBookId={1}
        selectedChapter={1}
        onSelectBookChapter={onSelect}
      />
    );

    const searchInput = screen.getByLabelText('ابحث باسم السفر');
    fireEvent.change(searchInput, { target: { value: 'متى' } });
    fireEvent.click(screen.getByRole('button', { name: /إنجيل متى/i }));
    fireEvent.click(screen.getByRole('button', { name: 'الإصحاح 3' }));

    expect(onSelect).toHaveBeenCalledWith(47, 2, 3);
    expect(onClose).toHaveBeenCalled();
  });

  it('renders BibleSearchModal discovery chips, filters by category, and previews in place', async () => {
    const onSelectArticle = vi.fn();
    render(
      <BibleSearchModal
        isOpen={true}
        onClose={vi.fn()}
        onSelectArticle={onSelectArticle}
      />
    );

    expect(screen.getByText('موضوعات مقترحة للاستكشاف السريع')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'الأجبية' }));

    await waitFor(() => {
      expect(screen.getByText('مقال تجريبي شامل')).toBeInTheDocument();
      expect(screen.getByText('مخطوطة قمران')).toBeInTheDocument();
    });

    // Category filter chip narrows down results
    const filterBar = screen.getByLabelText('تصفية النتائج حسب القسم');
    fireEvent.click(within(filterBar).getByRole('button', { name: /المخطوطات/i }));
    await waitFor(() => {
      const dialog = screen.getByRole('dialog', { name: 'البحث في الموسوعة' });
      expect(within(dialog).getByText('مخطوطة قمران')).toBeInTheDocument();
      expect(within(dialog).queryByText('مقال تجريبي شامل')).not.toBeInTheDocument();
    });

    // Clicking result opens quick preview WITHOUT closing search modal or calling onSelectArticle
    fireEvent.click(screen.getByText('مخطوطة قمران'));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /معاينة مقال:/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('dialog', { name: 'البحث في الموسوعة' })).toBeInTheDocument();
    expect(onSelectArticle).not.toHaveBeenCalled();
  });

  it('parses multi-part encyclopedia titles into clean main title and part badge', () => {
    expect(parseArticleCardTitle('إبراهيم 2 — الجزء 01')).toEqual({
      fullTitle: 'إبراهيم 2 — الجزء 01',
      mainTitle: 'إبراهيم 2',
      partLabel: 'الجزء 01',
    });
    expect(parseArticleCardTitle('إبراهيم')).toEqual({
      fullTitle: 'إبراهيم',
      mainTitle: 'إبراهيم',
      partLabel: null,
    });
  });

  it('renders compact single-row controls, display settings popover, prominent close button, and bottom smart nav drawer in ArticleQuickModal', async () => {
    render(<ArticleQuickModal articleId={42} isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('مقال تجريبي شامل')).toBeInTheDocument();
    });

    // Clear prominent X close button & quick font size stepper stay in the single slim row
    expect(screen.getByRole('button', { name: 'إغلاق المعاينة' })).toHaveTextContent('إغلاق');
    expect(screen.getByRole('button', { name: 'تصغير الخط' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تكبير الخط' })).toBeInTheDocument();

    // Secondary font family, colors, line-height, and utilities live inside one popover
    expect(screen.queryByTestId('article-display-popover')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'إعدادات الخط واللون والخيارات' }));

    const popover = await screen.findByTestId('article-display-popover');
    expect(within(popover).getByRole('button', { name: 'قاهري' })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'تجوال' })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'نسخ' })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'أميري' })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'نسخ نص المقال' })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'نسخ رابط المقال' })).toBeInTheDocument();

    // Switch reading color swatch and verify reading surface updates immediately
    fireEvent.click(within(popover).getByRole('button', { name: 'ورقي دافئ' }));
    expect(document.querySelector('[data-reading-theme="sepia"]')).toBeInTheDocument();

    fireEvent.click(within(popover).getByRole('button', { name: 'نهاري نقي' }));
    expect(document.querySelector('[data-reading-theme="paper"]')).toBeInTheDocument();

    // Bottom Smart Navigation drawer opens and lists sibling items
    const smartNavBtn = screen.getByRole('button', { name: /1 من 2|١ من ٢/i });
    fireEvent.click(smartNavBtn);
    await waitFor(() => {
      const drawer = screen.getByTestId('smart-nav-drawer');
      expect(within(drawer).getByText(/المقال التالي رقم 43/)).toBeInTheDocument();
    });
  });

  it('expands branch article cards inline inside EncyclopediaMindMap drawer', async () => {
    let secId = 1;
    const mindMapCats: BibleCategory[] = ENCYCLOPEDIA_SECTIONS.map((group, idx) => ({
      id: idx + 1,
      code: group.id,
      title: group.title,
      subtitle: group.subtitle,
      icon: group.icon,
      display_order: idx + 1,
      sections: group.sectionCodes.map((code, sIdx) => ({
        id: secId++,
        category_id: idx + 1,
        code,
        title: `فرع ${code}`,
        icon: '📜',
        doc_count: 2,
        description: 'وصف فرع',
        display_order: sIdx + 1,
      })),
    }));

    render(<EncyclopediaMindMap categories={mindMapCats} variant="full" />);

    const drawer = screen.getByTestId('mindmap-active-drawer');
    const quickBtns = within(drawer).getAllByRole('button', { name: /عرض سريع/i });
    fireEvent.click(quickBtns[0]);

    await waitFor(() => {
      const inlineTray = screen.getByTestId('mindmap-inline-articles');
      expect(within(inlineTray).getByText('مقال تجريبي شامل')).toBeInTheDocument();
    });
  });
});
