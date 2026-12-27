import DOMPurify from 'dompurify';

export interface ArticleTocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface PreparedArticle {
  html: string;
  headings: ArticleTocHeading[];
  plainText: string;
  wordCount: number;
  readingMinutes: number;
}

export interface ParsedArticleCardTitle {
  fullTitle: string;
  mainTitle: string;
  partLabel: string | null;
}

/**
 * Splits multi-part encyclopedia titles (e.g. "إبراهيم 2 — الجزء 01") into a
 * clean main headline and a distinct part badge so cards scan effortlessly.
 */
export function parseArticleCardTitle(rawTitle: string): ParsedArticleCardTitle {
  const fullTitle = (rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!fullTitle) {
    return { fullTitle: '', mainTitle: '', partLabel: null };
  }

  const separators = [' — ', ' – ', ' - '];
  for (const sep of separators) {
    const idx = fullTitle.lastIndexOf(sep);
    if (idx === -1) continue;
    const left = fullTitle.slice(0, idx).trim();
    const right = fullTitle.slice(idx + sep.length).trim();
    if (left.length >= 2 && right.length >= 2 && right.length <= 48) {
      return {
        fullTitle,
        mainTitle: left,
        partLabel: right,
      };
    }
  }

  return {
    fullTitle,
    mainTitle: fullTitle,
    partLabel: null,
  };
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isBinaryContent(content: string): boolean {
  if (!content || typeof content !== 'string') return false;
  if (/GIF8[79]a/i.test(content)) return true;
  if (/JFIF/i.test(content)) return true;
  if (/Software:\s*Microsoft Office/i.test(content)) return true;
  if (content.startsWith('\xFF\xD8\xFF') || content.startsWith('\x89PNG')) return true;
  if (content.includes('\u0000')) return true;
  const fffdCount = (content.match(/[\uFFFD]/g) || []).length;
  if (fffdCount > 5) return true;
  let badChars = 0;
  const sample = content.slice(0, 500);
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 0xFFFD || code === 0 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
      badChars++;
    }
  }
  return badChars > 10;
}

export function buildArchivalCardHtml(title?: string, slug?: string, reason?: string): string {
  const safeTitle = escapeHtml(title || 'وثيقة أرشيفية');
  const safeSlug = escapeHtml(slug || '');
  const safeReason = escapeHtml(
    reason || 'هذه المادة عبارة عن مخطط توضيحي أو لوحة أطلس أرشيفية ملحقة ضمن النسخة التوثيقية للموسوعة الكنسية.'
  );
  return `<div class="archival-notice-card my-8 p-6 md:p-8 rounded-3xl bg-amber-500/5 border border-amber-500/20 text-center">
  <div class="inline-flex items-center justify-center w-14 h-14 mb-4 rounded-2xl bg-amber-500/10 text-amber-500 text-3xl shadow-inner">
    📜
  </div>
  <h3 class="text-xl font-bold text-gold mb-2">${safeTitle}</h3>
  <p class="text-content-secondary leading-relaxed text-sm md:text-base max-w-lg mx-auto mb-4">
    ${safeReason}
  </p>
  ${safeSlug ? `<div class="inline-block px-3 py-1 rounded-lg bg-canvas/60 border border-line text-content-muted text-xs font-mono" dir="ltr">${safeSlug}</div>` : ''}
</div>`;
}

export function formatArticleProse(html: string, title?: string, slug?: string): string {
  if (!html || typeof html !== 'string') {
    return title ? buildArchivalCardHtml(title, slug) : '';
  }

  if (isBinaryContent(html)) {
    return buildArchivalCardHtml(title, slug);
  }

  // 1. Remove legacy web ad residues / broken image artifacts
  let cleaned = html
    .replace(/<p class="verse-p">\s*Image:[\s\S]*?<\/p>/gi, '')
    .replace(/<p class="verse-p">\s*صورة في\s*:?[\s\S]*?<\/p>/gi, '')
    .replace(/<p class="verse-p">\s*Arabic Bible Search[\s\S]*?<\/p>/gi, '')
    .replace(/<p class="verse-p">\s*البحث في الإنجيل[\s\S]*?<\/p>/gi, '');

  // 2. Remove legacy inline attributes that squeeze tables and text (skip v2 semantic HTML)
  const isV2SemanticHtml = /class=["'](?:doc-|bible-prose-p|rmw-section-title|verse-p|article-toc)/.test(cleaned);
  if (!isV2SemanticHtml) {
    cleaned = cleaned
      .replace(/width=["']\d+%?["']/gi, '')
      .replace(/height=["']\d+%?["']/gi, '')
      .replace(/align=["'](right|left|center)["']/gi, '')
      .replace(/style=["'][^"']*(float|width\s*:\s*\d+)[^"']*["']/gi, '');
  }

  // 3. Reconstitute fragmented verse-p blocks without verse numbers into cohesive paragraphs
  cleaned = cleaned.replace(/(?:<p class="verse-p">(?!<span class=["']verse-num["']>)([\s\S]*?)<\/p>\s*)+/gi, (match) => {
    const pRegex = /<p class="verse-p">([\s\S]*?)<\/p>/gi;
    let pMatch: RegExpExecArray | null;
    const pieces: string[] = [];
    while ((pMatch = pRegex.exec(match)) !== null) {
      const text = pMatch[1].trim();
      if (text) pieces.push(text);
    }
    if (pieces.length === 0) return '';

    const paragraphs: string[] = [];
    let currentParagraph = '';

    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];

      if (/^[.,؛:!?()\]]+$/.test(piece) || /^[.,؛:!?)]/.test(piece)) {
        currentParagraph = (currentParagraph.trim() + piece).trim();
        continue;
      }

      const isExplicitHeader = piece.length <= 40 && (piece.startsWith('✦') || piece.endsWith(':'));

      if (isExplicitHeader && currentParagraph.length > 0) {
        paragraphs.push(currentParagraph.trim());
        currentParagraph = '';
      }

      if (!currentParagraph) {
        currentParagraph = piece;
      } else {
        const prevTrim = currentParagraph.trim();
        const endsWithTerminal = /[.!?؛]$/.test(prevTrim);

        if (endsWithTerminal && currentParagraph.length > 300 && (piece.startsWith('-') || piece.startsWith('•') || piece.length > 50)) {
          paragraphs.push(currentParagraph.trim());
          currentParagraph = piece;
        } else {
          currentParagraph += ' ' + piece;
        }
      }

      if (isExplicitHeader) {
        paragraphs.push(currentParagraph.trim());
        currentParagraph = '';
      }
    }

    if (currentParagraph.trim()) {
      paragraphs.push(currentParagraph.trim());
    }

    return paragraphs
      .map((p) => {
        if (p.length <= 40 && (p.startsWith('✦') || p.endsWith(':'))) {
          return `<h3 class="doc-heading text-lg md:text-xl font-bold text-gold mt-6 mb-3">${p}</h3>`;
        }
        return `<p class="bible-prose-p mb-4 text-justify leading-loose">${p}</p>`;
      })
      .join('\n');
  });

  const visibleText = cleaned.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
  const hasVisualElement = /<(?:img|table|svg|iframe|video|audio)\b/i.test(cleaned);
  if (!visibleText && !hasVisualElement) {
    return buildArchivalCardHtml(
      title,
      slug,
      'هذه الوثيقة فهرسية أو لوحة خريطة مصوّرة من أرشيف الموسوعة الكنسية؛ لا يتوفر نص وصفي إضافي لهذه الصفحة.'
    );
  }

  return cleaned;
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTagsToText(html: string): string {
  return decodeBasicEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
}

/**
 * Injects deterministic `id="art-sec-N"` attributes onto heading elements
 * (`h2`, `h3`, and elements carrying `doc-heading` / `rmw-section-title`)
 * and extracts up to 40 clean table-of-contents entries.
 */
export function injectHeadingIdsAndExtractToc(html: string): {
  html: string;
  headings: ArticleTocHeading[];
} {
  if (!html || typeof html !== 'string') {
    return { html: '', headings: [] };
  }

  const headings: ArticleTocHeading[] = [];
  let counter = 0;
  const usedIds = new Set<string>();

  const tagRegex = /<(h[23]|div|p)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;

  const updated = html.replace(tagRegex, (fullMatch, tagName: string, rawAttrs: string | undefined, innerHtml: string) => {
    const tagLower = tagName.toLowerCase();
    const attrs = rawAttrs || '';
    const isH2OrH3 = tagLower === 'h2' || tagLower === 'h3';
    const hasHeadingClass = /\bclass=["'][^"']*\b(?:doc-heading|rmw-section-title)\b[^"']*["']/i.test(attrs);

    if (!isH2OrH3 && !hasHeadingClass) {
      return fullMatch;
    }

    const cleanLabel = decodeBasicEntities(innerHtml.replace(/<[^>]*>/g, ' '));
    if (!cleanLabel || cleanLabel.length < 2) {
      return fullMatch;
    }

    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    let headingId = idMatch?.[1]?.trim() || '';

    if (!headingId || usedIds.has(headingId)) {
      counter += 1;
      headingId = `art-sec-${counter}`;
      while (usedIds.has(headingId)) {
        counter += 1;
        headingId = `art-sec-${counter}`;
      }
    }
    usedIds.add(headingId);

    if (headings.length < 40) {
      headings.push({
        id: headingId,
        text: cleanLabel.length > 90 ? `${cleanLabel.slice(0, 87)}...` : cleanLabel,
        level: tagLower === 'h3' ? 3 : 2,
      });
    }

    if (idMatch) {
      return fullMatch;
    }
    return `<${tagName} id="${headingId}"${attrs}>${innerHtml}</${tagName}>`;
  });

  return { html: updated, headings };
}

export function sanitizeAndPrepareArticle(
  rawContent: string,
  title?: string,
  slug?: string
): PreparedArticle {
  const formatted = formatArticleProse(rawContent || '', title, slug);
  const { html: withIds, headings } = injectHeadingIdsAndExtractToc(formatted);
  const sanitized =
    typeof window !== 'undefined'
      ? DOMPurify.sanitize(withIds, {
          ADD_ATTR: ['target', 'rel', 'loading', 'dir', 'colspan', 'rowspan', 'id'],
          FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
          ALLOW_UNKNOWN_PROTOCOLS: false,
        })
      : '';

  const plainText = stripTagsToText(formatted);
  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 180));

  return {
    html: sanitized,
    headings,
    plainText,
    wordCount,
    readingMinutes,
  };
}
