import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TenSectionSelector from '@/components/Bible/TenSectionSelector';
import { ENCYCLOPEDIA_SECTIONS } from '@/lib/bible/encyclopedia-sections';
import type { BibleCategory } from '@/lib/api/bible';

vi.mock('next/link', () => ({
  default: ({ children, href }: any) => <a href={href}>{children}</a>,
}));

// Build mock categories mirroring the 11-category v2 dataset structure.
let nextSecId = 1;
const categories: BibleCategory[] = ENCYCLOPEDIA_SECTIONS.map((group, idx) => ({
  id: idx + 1,
  code: group.id,
  title: group.title,
  subtitle: group.subtitle,
  icon: group.icon,
  display_order: idx + 1,
  sections: group.sectionCodes.map((code, sIdx) => ({
    id: nextSecId++,
    category_id: idx + 1,
    code,
    title: `فرع ${code}`,
    icon: '📜',
    doc_count: 10,
    description: `وصف ${code}`,
    display_order: sIdx + 1,
  })),
}));

const totalSections = ENCYCLOPEDIA_SECTIONS.reduce((sum, g) => sum + g.sectionCodes.length, 0);

describe('TenSectionSelector (11-section encyclopedia hub)', () => {
  it('renders 11 groups, each with its assigned sub-sections, and shows unique links', () => {
    render(
      <TenSectionSelector
        categories={categories}
        onSelectCategory={vi.fn()}
      />
    );

    expect(screen.getByText('11 قسماً')).toBeInTheDocument();

    ENCYCLOPEDIA_SECTIONS.forEach((g) => {
      expect(screen.getByText(g.title)).toBeInTheDocument();
    });

    const allLinks = screen.getAllByRole('link');
    const sectionLinks = allLinks.filter((l) => (l.getAttribute('href') || '').startsWith('/bible/section/'));
    expect(sectionLinks).toHaveLength(totalSections);
    const hrefs = sectionLinks.map((l) => l.getAttribute('href'));
    expect(new Set(hrefs).size).toBe(totalSections);

    ENCYCLOPEDIA_SECTIONS.forEach((g) => {
      const headingEl = screen.getByText(g.title);
      const groupEl = headingEl.closest('[data-encyclopedia-group]');
      expect(groupEl).not.toBeNull();
      g.sectionCodes.forEach((code) => {
        const linksInGroup = within(groupEl as HTMLElement).getAllByRole('link', { name: /تصفح وثائق القسم/i });
        const hasCorrect = linksInGroup.some((l) => l.getAttribute('href') === `/bible/section/${code}`);
        expect(hasCorrect).toBeTruthy();
      });
    });

    const marathonLink = screen.getByRole('link', { name: /الماراثون/i });
    expect(marathonLink).toHaveAttribute('href', '/marathon');
  });
});
