import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EncyclopediaMindMap from '@/components/Bible/EncyclopediaMindMap';
import { ENCYCLOPEDIA_SECTIONS } from '@/lib/bible/encyclopedia-sections';
import type { BibleCategory } from '@/lib/api/bible';

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
}));

let secId = 1;
const mockCategories: BibleCategory[] = ENCYCLOPEDIA_SECTIONS.map((group, idx) => ({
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
    title: `قسم ${code}`,
    icon: '📄',
    doc_count: 5,
    description: '',
    display_order: sIdx + 1,
  })),
}));

const mockStats = {
  total_articles: 47890,
  total_sections: 60,
  total_categories: 11,
  dataset_version: 'v2.0.0',
  daily_verse: { text: 'آية', reference: 'مرجع', theme: 'محور' },
};

describe('EncyclopediaMindMap (11-section interactive mind map)', () => {
  it('renders central hub, SVG connectors, and all 11 section nodes with links', () => {
    render(<EncyclopediaMindMap categories={mockCategories} stats={mockStats} variant="full" />);

    expect(screen.getByTestId('encyclopedia-mindmap')).toBeInTheDocument();
    expect(screen.getByTestId('mindmap-connectors')).toBeInTheDocument();
    expect(screen.getByText('11 قسماً معتمداً')).toBeInTheDocument();

    for (const group of ENCYCLOPEDIA_SECTIONS) {
      const nodes = document.querySelectorAll(`[data-mindmap-node="${group.id}"]`);
      expect(nodes.length).toBeGreaterThanOrEqual(1);
      const openLink = screen.getAllByRole('link', { name: `افتح قسم ${group.title}` });
      expect(openLink[0]).toHaveAttribute('href', `/bible/section/${group.id}`);
    }
  });

  it('expands selected section sub-branches in the drawer when clicking a node', () => {
    render(<EncyclopediaMindMap categories={mockCategories} stats={mockStats} variant="home" />);

    const drawer = screen.getByTestId('mindmap-active-drawer');
    expect(within(drawer).getByText('النص الكتابي')).toBeInTheDocument();

    const manuscriptsNode = document.querySelector('[data-mindmap-node="manuscripts"]') as HTMLElement;
    const selectBtn = within(manuscriptsNode).getByRole('button');
    fireEvent.click(selectBtn);

    expect(within(drawer).getByText('المخطوطات')).toBeInTheDocument();
    const fullLink = within(drawer).getByRole('link', { name: /استعراض القسم الكامل/i });
    expect(fullLink).toHaveAttribute('href', '/bible/section/manuscripts');
    const subLink = within(drawer).getByRole('link', { name: /قسم sec-04-biblical/i });
    expect(subLink).toHaveAttribute('href', '/bible/section/sec-04-biblical');
  });

  it('supports collapsing and re-expanding on the home variant', () => {
    render(<EncyclopediaMindMap categories={mockCategories} stats={mockStats} variant="home" />);

    const toggleBtn = screen.getByRole('button', { name: /إخفاء/i });
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('mindmap-active-drawer')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /عرض الخريطة/i }));
    expect(screen.getByTestId('mindmap-active-drawer')).toBeInTheDocument();
  });
});
