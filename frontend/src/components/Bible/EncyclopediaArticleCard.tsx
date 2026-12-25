'use client';

import Link from 'next/link';
import { BookOpen, ChevronLeft, ExternalLink, FileText, Star } from 'lucide-react';
import type { BibleSectionArticleSummary } from '@/lib/api/bible';
import { parseArticleCardTitle } from '@/lib/bible/article-format';

export interface EncyclopediaArticleCardProps {
  article: BibleSectionArticleSummary;
  viewMode?: 'grid' | 'list';
  sectionIcon?: string;
  sectionTitle?: string;
  isBookmarked: boolean;
  onOpen: (articleId: number) => void;
  onToggleBookmark: (article: BibleSectionArticleSummary) => void;
  onCloseParent?: () => void;
}

export default function EncyclopediaArticleCard({
  article,
  viewMode = 'grid',
  sectionIcon,
  sectionTitle,
  isBookmarked,
  onOpen,
  onToggleBookmark,
  onCloseParent,
}: EncyclopediaArticleCardProps) {
  const parsed = parseArticleCardTitle(article.title);
  const metaLabel = article.book
    ? `${article.book}${article.ch && article.ch > 0 ? ` • إصحاح ${article.ch}` : ''}`
    : sectionTitle || 'وثيقة معتمدة';

  const handleOpen = () => onOpen(article.id);
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpen();
    }
  };

  if (viewMode === 'list') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={handleKeyDown}
        title={parsed.fullTitle}
        className="group relative flex cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-2xl border border-line/85 bg-gradient-to-l from-card via-nav/95 to-canvas/90 px-4 py-3.5 text-right font-cairo shadow-card transition-all duration-quick hover:-translate-y-0.5 hover:border-gold/65 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        {/* Subtle right gold accent */}
        <span
          aria-hidden="true"
          className="absolute inset-y-2.5 right-0 w-1 rounded-l-full bg-gold/45 transition-all group-hover:w-1.5 group-hover:bg-gold"
        />

        <div className="flex min-w-0 flex-1 items-center gap-3 pr-1.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold/25 bg-gold/10 text-base text-gold shadow-sm"
          >
            {sectionIcon ? sectionIcon : <FileText className="h-4 w-4" />}
          </span>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-cairo text-sm font-extrabold leading-snug text-content transition-colors group-hover:text-gold sm:text-[15px]">
                {parsed.mainTitle}
              </h3>
              {parsed.partLabel && (
                <span className="inline-flex shrink-0 items-center rounded-full border border-gold/35 bg-gold/15 px-2.5 py-0.5 font-cairo text-[11px] font-bold text-gold">
                  {parsed.partLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
              <span className="font-mono font-bold text-gold/85">#{article.id}</span>
              <span>•</span>
              <span className="truncate">{metaLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={
              isBookmarked
                ? `إزالة ${article.title} من المفضلة`
                : `حفظ ${article.title} في المفضلة`
            }
            aria-pressed={isBookmarked}
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(article);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
              isBookmarked
                ? 'border-gold bg-gold/20 text-gold'
                : 'border-line bg-canvas text-content-muted hover:border-gold/55 hover:text-gold'
            }`}
          >
            <Star className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>

          <Link
            href={`/bible/reader/${article.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onCloseParent?.();
            }}
            aria-label={`فتح ${article.title} في صفحة كاملة`}
            title="فتح في صفحة كاملة"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/55 hover:text-gold"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>

          <span className="hidden items-center gap-1 rounded-xl border border-gold/35 bg-gold/10 px-3 py-1.5 font-cairo text-xs font-bold text-gold transition-colors group-hover:bg-gold group-hover:text-brand-on sm:inline-flex">
            <span>قراءة في نافذة</span>
            <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      title={parsed.fullTitle}
      className="bible-section-card group relative flex min-h-[168px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-line/85 bg-gradient-to-br from-card via-nav/95 to-canvas/90 p-4 pr-5 text-right font-cairo shadow-card transition-all duration-quick hover:-translate-y-1 hover:border-gold/70 hover:shadow-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      {/* Decorative right gold accent bar */}
      <span
        aria-hidden="true"
        className="absolute inset-y-3 right-0 w-1 rounded-l-full bg-gold/45 transition-all duration-quick group-hover:inset-y-2 group-hover:w-1.5 group-hover:bg-gold"
      />

      {/* Top glow line on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-l from-transparent via-gold/50 to-transparent opacity-0 transition-opacity duration-quick group-hover:opacity-100"
      />

      <div className="space-y-3">
        {/* Top Row: Emblem + Part/Chapter badge | Actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 text-base text-gold shadow-sm"
            >
              {sectionIcon ? sectionIcon : <BookOpen className="h-4 w-4" />}
            </span>

            {parsed.partLabel ? (
              <span className="inline-flex max-w-[140px] items-center truncate rounded-full border border-gold/35 bg-gold/15 px-2.5 py-0.5 font-cairo text-[11px] font-bold text-gold">
                {parsed.partLabel}
              </span>
            ) : article.ch && article.ch > 0 ? (
              <span className="inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 font-cairo text-[11px] font-bold text-gold">
                إصحاح {article.ch}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span className="hidden rounded-md border border-line/70 bg-canvas/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-content-muted sm:inline-block">
              #{article.id}
            </span>
            <button
              type="button"
              aria-label={
                isBookmarked
                  ? `إزالة ${article.title} من المفضلة`
                  : `حفظ ${article.title} في المفضلة`
              }
              aria-pressed={isBookmarked}
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark(article);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                isBookmarked
                  ? 'border-gold bg-gold/20 text-gold'
                  : 'border-line bg-canvas/90 text-content-muted hover:border-gold/55 hover:text-gold'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
            </button>
            <Link
              href={`/bible/reader/${article.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onCloseParent?.();
              }}
              aria-label={`فتح ${article.title} في صفحة كاملة`}
              title="فتح في صفحة كاملة"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/90 text-content-muted transition-colors hover:border-gold/55 hover:text-gold"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Crisp Cairo Title */}
        <h3 className="line-clamp-2 font-cairo text-base font-extrabold leading-relaxed text-content transition-colors group-hover:text-gold sm:text-[17px]">
          {parsed.mainTitle}
        </h3>
      </div>

      {/* Footer Metadata + Read CTA Pill */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/60 pt-3">
        <span className="truncate font-cairo text-[11px] font-medium text-content-muted">
          {metaLabel}
        </span>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-gold/35 bg-gold/10 px-2.5 py-1 font-cairo text-[11px] font-bold text-gold transition-all duration-quick group-hover:border-gold group-hover:bg-gold group-hover:text-brand-on">
          <span>فتح للقراءة</span>
          <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}
