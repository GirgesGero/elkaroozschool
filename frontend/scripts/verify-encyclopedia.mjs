/**
 * Verification harness for browser-encyclopedia.ts against v2 dataset.
 *
 * Runs the REAL loader logic against the REAL static dataset by stubbing
 * `fetch` and `window` (the loader needs DecompressionStream).
 *
 *   node --experimental-strip-types scripts/verify-encyclopedia.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_SRC = path.resolve(HERE, '..', 'src');
const ROOT = path.resolve(HERE, '..', 'public', 'storage', 'bible-dataset', 'v2');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = path.join(FRONTEND_SRC, specifier.slice(2));
      const file = fs.existsSync(`${target}.ts`) ? `${target}.ts` : target;
      return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

globalThis.window = globalThis;
let bytesServed = 0;
let fetchCount = 0;
const fetchedFiles = [];
globalThis.fetch = async (url) => {
  const rel = String(url).replace('/storage/bible-dataset/v2/', '');
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) {
    return { ok: false, status: 404, async arrayBuffer() { return new ArrayBuffer(0); } };
  }
  fetchCount++;
  fetchedFiles.push(rel);
  const buf = fs.readFileSync(file);
  bytesServed += buf.length;
  return {
    ok: true,
    status: 200,
    async arrayBuffer() { return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); },
  };
};

const mod = await import('../src/lib/bible/browser-encyclopedia.ts');
const {
  getCategories, getSections, getStats, getArticle, getSectionArticles,
  searchBible, normalizeArabic, getManifest, bibleMemoryStats,
  clearBibleMemoryCache,
} = mod;

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  PASS  ${name}${extra ? ' — ' + extra : ''}`); }
  else { fail++; console.log(`  FAIL  ${name}${extra ? ' — ' + extra : ''}`); }
};

console.log('\n=== 1. gzip + manifest (v2) ===');
ok('DecompressionStream detected', bibleMemoryStats().gzipSupported);
const m = await getManifest();
ok('manifest loads v2.0.0', m?.dataset_version === 'v2.0.0', `v=${m?.dataset_version}`);
ok('manifest article_count === 47890', m?.statistics?.article_count === 47890, `n=${m?.statistics?.article_count}`);
ok('shard count from manifest', m?.statistics?.search_shard_count === 64);

console.log('\n=== 2. 11-category taxonomy ===');
const cats = await getCategories();
const secs = await getSections();
ok('11 categories', cats.length === 11, `got ${cats.length}`);
ok('60 sub-sections', secs.length === 60, `got ${secs.length}`);
const scripture = cats.find(c => c.code === 'scripture');
ok('category "scripture" present', !!scripture, scripture?.title);
const scriptureSecs = await getSections('scripture');
ok('filter by category works', scriptureSecs.length === 3 && scriptureSecs.every(s => s.category_id === scripture.id), `n=${scriptureSecs.length}`);

console.log('\n=== 3. stats ===');
const st = await getStats();
ok('stats total_articles', st.total_articles === 47890, `n=${st.total_articles}`);
ok('stats total_sections', st.total_sections === 60);
ok('stats total_categories', st.total_categories === 11);

console.log('\n=== 4. rich HTML preservation ===');
const gen1 = await getArticle({ book: 'سفر التكوين', ch: 1 });
ok('Genesis 1 resolves', !!gen1 && gen1.chapter_num === 1, `id=${gen1?.id} title=${gen1?.title}`);
ok('Genesis 1 has verse-p markup', gen1?.content?.includes('<p class="verse-p"><span class="verse-num">1</span>'));
ok('Genesis 1 preserves Arabic diacritics', /[\u064B-\u0652]/.test(gen1?.content ?? ''));

const atlasOt = secs.find(s => s.code === 'sec-06-ot');
const atlasItems = atlasOt ? await getSectionArticles(atlasOt.id, 1, 5) : { items: [] };
const mapArt = atlasItems.items[0] ? await getArticle({ id: atlasItems.items[0].id }) : null;
ok('Atlas map article contains extracted image tag', !!mapArt?.content?.includes('<img src="/storage/bible-dataset/v2/images/'));

console.log('\n=== 5. section article index & lookup ===');
const sa = await getSectionArticles(scriptureSecs[0].id, 1, 5);
ok('sec-01-tashkeel index has 1335 chapters', sa.total === 1335, `total=${sa.total}`);
ok('page respects limit', sa.items.length === 5);
const a2 = await getArticle({ slug: sa.items[1].slug });
ok('lookup by slug', !!a2 && a2.id === sa.items[1].id, `id=${a2?.id}`);
ok('prev/next ids computed', a2?.prev_id === sa.items[0].id, `prev=${a2?.prev_id} next=${a2?.next_id}`);

console.log('\n=== 6. search & crc32 shard routing ===');
const shardFiles = fs.readdirSync(path.join(ROOT, 'search', 'shards')).sort();
ok('64 shard files on disk', shardFiles.length === 64, `got ${shardFiles.length}`);
const r1 = await searchBible('الرسل', { limit: 10 });
ok('search returns results', r1.total > 0, `"الرسل" total=${r1.total}`);
ok('search page <= limit', r1.results.length <= 10, `n=${r1.results.length}`);
ok('every result has title+id', r1.results.every(x => x.title && Number.isFinite(x.id)));

console.log('\n=== 7. normalization & prefix expansion ===');
ok('أ -> ا', normalizeArabic('أ') === 'ا');
ok('ة -> ه', normalizeArabic('صحة') === 'صحه');
ok('diacritics stripped', normalizeArabic('كُلُّ') === normalizeArabic('كل'));

const rp1 = await searchBible('المسي', { limit: 5 });
ok('truncated "المسي" finds results', rp1.total > 0, `total=${rp1.total}`);
ok('"المسي" prefix-expanded', (rp1.prefix_expanded ?? []).includes('المسي'));
const rp3 = await searchBible('ززززز', { limit: 5 });
ok('non-prefix nonsense stays 0', rp3.total === 0);

console.log('\n=== 8. pagination & section filter ===');
const p1 = await searchBible('ايمان', { limit: 5, page: 1 });
const p2 = await searchBible('ايمان', { limit: 5, page: 2 });
ok('page1 has results', p1.results.length > 0, `total=${p1.total}`);
ok('page2 disjoint from page1', !p1.results.some(a => p2.results.some(b => b.id === a.id)));

const sf = await searchBible('الكتاب', { limit: 10, sectionId: scriptureSecs[0].id });
ok('section filter narrows', sf.results.every(x => x.section_id === scriptureSecs[0].id), `total=${sf.total}`);

console.log('\n=== 9. cold search & concurrency efficiency ===');
clearBibleMemoryCache();
bytesServed = 0;
fetchCount = 0;
fetchedFiles.length = 0;
const raced = await Promise.all([
  searchBible('محبة', { limit: 10 }),
  getStats(),
]);
ok('both racing callers returned data', raced[0].results.length > 0 && !!raced[1]);
const dupes = fetchedFiles.filter((f, i) => fetchedFiles.indexOf(f) !== i);
ok('no file fetched twice under concurrency', dupes.length === 0, `${fetchedFiles.length} unique files`);

console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
console.log(`dataset total: ${((m?.storage?.total_gz_dataset_bytes ?? 0) / 1048576).toFixed(2)} MB | test network: ${(bytesServed / 1e6).toFixed(2)} MB across ${fetchCount} files`);
process.exit(fail ? 1 : 0);
