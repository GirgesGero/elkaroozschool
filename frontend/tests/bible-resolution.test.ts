import { describe, it, expect } from 'vitest';
import {
  getSections,
  getCategories,
  getArticle,
  getSectionArticles,
  searchBible,
  clearBibleMemoryCache,
  decodeHtmlEntities,
} from '@/lib/bible/browser-encyclopedia';

describe('Bible 11-Section & Resolution Tests (v2 dataset)', () => {
  it('loads all 11 authoritative categories', async () => {
    const cats = await getCategories();
    expect(cats.length).toBe(11);
    const codes = cats.map((c) => c.code);
    expect(codes).toEqual([
      'scripture',
      'commentaries',
      'translations',
      'manuscripts',
      'theology-apologetics',
      'atlas',
      'characters',
      'places-history',
      'competitions-curricula',
      'dictionaries',
      'liturgy',
    ]);
  });

  it('loads sections filtered by category code and legacy alias', async () => {
    const scriptureSections = await getSections('scripture');
    expect(scriptureSections.length).toBe(3);
    expect(scriptureSections.some((s) => s.code === 'sec-01-tashkeel')).toBe(true);

    const legacyBible = await getSections('bible');
    expect(legacyBible.length).toBe(3);

    const commentariesSections = await getSections('commentaries');
    expect(commentariesSections.length).toBe(5);
    expect(commentariesSections.some((s) => s.code === 'sec-02-fikry')).toBe(true);
  });

  it('loads all v2 sub-sections when no category code is passed', async () => {
    const allSections = await getSections();
    expect(allSections.length).toBe(60);
  });

  describe('resolveArticleId strict Biblical book resolution', () => {
    it('accurately resolves Exodus chapter 2 with formatted verse HTML and diacritics', async () => {
      const art = await getArticle({ book: 'سفر الخروج', ch: 2 });
      expect(art).not.toBeNull();
      expect(art!.id).toBeGreaterThan(1);
      expect(art!.book_name).toContain('الخروج');
      expect(art!.chapter_num).toBe(2);
      expect(art!.content).toContain('<p class="verse-p"><span class="verse-num">1</span>');
      // Preserves Arabic diacritics (tashkeel) from Van Dyck tashkeel source
      expect(/[\u064B-\u0652]/.test(art!.content)).toBe(true);
    });

    it('distinguishes Gospel of John from 1 John, 2 John, 3 John, and Revelation', async () => {
      const gospelJohn = await getArticle({ book: 'إنجيل يوحنا', ch: 1 });
      const firstJohn = await getArticle({ book: 'رسالة يوحنا الأولى', ch: 1 });
      const secondJohn = await getArticle({ book: 'رسالة يوحنا الثانية', ch: 1 });
      const thirdJohn = await getArticle({ book: 'رسالة يوحنا الثالثة', ch: 1 });
      const revelation = await getArticle({ book: 'سفر الرؤيا', ch: 1 });

      expect(gospelJohn).not.toBeNull();
      expect(firstJohn).not.toBeNull();
      expect(secondJohn).not.toBeNull();
      expect(thirdJohn).not.toBeNull();
      expect(revelation).not.toBeNull();

      const ids = [
        gospelJohn?.id,
        firstJohn?.id,
        secondJohn?.id,
        thirdJohn?.id,
        revelation?.id,
      ];
      expect(new Set(ids).size).toBe(5);

      expect(gospelJohn?.book_name).toContain('إنجيل يوحنا');
      expect(firstJohn?.book_name).toContain('الأولى');
      expect(secondJohn?.book_name).toContain('الثانية');
      expect(thirdJohn?.book_name).toContain('الثالثة');
      expect(revelation?.book_name).toContain('رؤيا');
    });

    it('resolves epistles with and without honorifics (Peter 1 & 2, Corinthians 1 & 2)', async () => {
      const pet1 = await getArticle({ book: 'رسالة بطرس الأولى', ch: 1 });
      const pet2 = await getArticle({ book: 'رسالة بطرس الثانية', ch: 1 });
      expect(pet1?.id).not.toBe(pet2?.id);
      expect(pet1?.book_name).toContain('بطرس');
      expect(pet2?.book_name).toContain('بطرس');

      const cor1 = await getArticle({ book: 'كورنثوس الأولى', ch: 1 });
      const cor2 = await getArticle({ book: 'كورنثوس الثانية', ch: 1 });
      expect(cor1?.id).not.toBe(cor2?.id);
      expect(cor1?.book_name).toContain('كورنثوس');
      expect(cor2?.book_name).toContain('كورنثوس');
    });
  });

  describe('Atlas maps and rich content formatting', () => {
    it('renders extracted embedded atlas images inside /storage/bible-dataset/v2/images/', async () => {
      const allSections = await getSections();
      const atlasOt = allSections.find((s) => s.code === 'sec-06-ot');
      expect(atlasOt).toBeDefined();
      const page = await getSectionArticles(atlasOt!.id, 1, 5);
      expect(page.items.length).toBeGreaterThan(0);
      const mapArt = await getArticle({ id: page.items[0].id });
      expect(mapArt).not.toBeNull();
      expect(mapArt!.content).toContain('<img src="/storage/bible-dataset/v2/images/');
    });
  });

  describe('Section navigation contract', () => {
    it('every category code returns filtered sections belonging to one category', async () => {
      const cats = await getCategories();
      for (const cat of cats) {
        const secs = await getSections(cat.code);
        expect(secs.length).toBeGreaterThan(0);
        const catIds = new Set(secs.map((s) => s.category_id));
        expect(catIds.size).toBe(1);
      }
    });

    it('clearBibleMemoryCache resets memoPromises so prefix search continues working after cache clear', async () => {
      const firstSearch = await searchBible('المسي', { limit: 5 });
      expect(firstSearch.total).toBeGreaterThan(0);

      clearBibleMemoryCache();

      const secondSearch = await searchBible('المسي', { limit: 5 });
      expect(secondSearch.total).toBe(firstSearch.total);
      expect(secondSearch.results.length).toBeGreaterThan(0);

      const artAfterClear = await getArticle({ book: 'سفر الخروج', ch: 2 });
      expect(artAfterClear?.chapter_num).toBe(2);
    });

    it('decodes double- and deeply-escaped HTML entities and enriches getSections() with category_title', async () => {
      expect(decodeHtmlEntities('&amp;quot;المحبة&amp;quot; &amp;amp; السلام')).toBe('"المحبة" & السلام');
      expect(
        decodeHtmlEntities('&amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;quot;اختبار&amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;quot;')
      ).toBe('"اختبار"');
      const secs = await getSections();
      const atlas = secs.find((s) => s.code === 'sec-06-ot');
      expect(atlas).toBeDefined();
      expect(atlas?.category_title).toBe('أطلس الكتاب المقدس');
    });

    it('resolves combined canonical deuterocanonical books and avoids cross-book collisions', async () => {
      const esther = await getArticle({ book: 'أستير وتتمة أستير', ch: 1 });
      expect(esther).not.toBeNull();
      expect(esther?.book_name).toContain('أستير');

      const baruch = await getArticle({ book: 'باروخ ورسالة إرميا', ch: 1 });
      expect(baruch).not.toBeNull();
      expect(baruch?.book_name).toMatch(/باروك|باروخ/);

      const daniel = await getArticle({ book: 'دانيال وتتمة دانيال', ch: 1 });
      expect(daniel).not.toBeNull();
      expect(daniel?.book_name).toContain('دانيال');

      // Disambiguation: short book names must not resolve to longer secondary books
      const joshua = await getArticle({ book: 'يشوع', ch: 30 });
      expect(joshua).toBeNull(); // Joshua has 24 chapters; must NOT fall into Sirach (51)

      const john = await getArticle({ book: 'إنجيل يوحنا', ch: 22 });
      expect(john).toBeNull(); // John has 21 chapters; must NOT fall into Revelation (22)

      const jeremiah = await getArticle({ book: 'إرميا', ch: 1 });
      expect(jeremiah?.book_name).not.toMatch(/مراث/);
    });
  });
});
