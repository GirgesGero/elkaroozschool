import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENCYCLOPEDIA_SECTIONS } from '@/lib/bible/encyclopedia-sections';

describe('Bible encyclopedia 11-section display taxonomy', () => {
  it('assigns every v2 dataset section to exactly one of the eleven requested groups', () => {
    const dataset = JSON.parse(
      readFileSync('public/storage/bible-dataset/v2/sections.json', 'utf8')
    ) as Array<{ code: string }>;
    const expectedTitles = [
      'النص الكتابي',
      'التفاسير الآبائية',
      'الترجمات',
      'المخطوطات',
      'اللاهوت والدفاعيات',
      'أطلس الكتاب المقدس',
      'الشخصيات',
      'الأماكن والتاريخ والشعوب',
      'المسابقات والمناهج والأسئلة',
      'قواميس الكتاب المقدس',
      'الليتورجيا والطقوس',
    ];

    expect(ENCYCLOPEDIA_SECTIONS.map(({ title }) => title)).toEqual(expectedTitles);
    expect(ENCYCLOPEDIA_SECTIONS.map(({ number }) => number)).toEqual([
      '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11',
    ]);
    const ids = ENCYCLOPEDIA_SECTIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(11);

    const assignedCodes = ENCYCLOPEDIA_SECTIONS.flatMap(({ sectionCodes }) => sectionCodes);
    expect(new Set(assignedCodes).size).toBe(assignedCodes.length);
    expect([...assignedCodes].sort()).toEqual(dataset.map(({ code }) => code).sort());

    expect(ENCYCLOPEDIA_SECTIONS.find(({ id }) => id === 'competitions-curricula')).toMatchObject({
      route: '/marathon',
    });
    expect(ENCYCLOPEDIA_SECTIONS.find(({ id }) => id === 'manuscripts')?.sectionCodes).toEqual([
      'sec-04-biblical',
      'sec-04-apologetic',
    ]);
    expect(ENCYCLOPEDIA_SECTIONS.find(({ id }) => id === 'liturgy')?.sectionCodes).toContain('sec-11-agpeya');
  });
});
