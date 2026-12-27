'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface ArticleImageLightboxModalProps {
  isOpen: boolean;
  src: string | null;
  alt?: string;
  onClose: () => void;
}

export default function ArticleImageLightboxModal({
  isOpen,
  src,
  alt,
  onClose,
}: ArticleImageLightboxModalProps) {
  const [zoom, setZoom] = useState(1);
  const open = isOpen && Boolean(src);
  const containerRef = useFocusTrap(open, onClose, undefined, { lockScroll: true });

  useEffect(() => {
    if (open) {
      setZoom(1);
    }
  }, [open, src]);

  if (!open || !src) return null;

  const zoomOut = () => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
  const zoomIn = () => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
  const resetZoom = () => setZoom(1);
  const toggleDoubleZoom = () => setZoom((z) => (z > 1.1 ? 1 : 2));

  const lightboxContent = (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={alt ? `معاينة الصورة: ${alt}` : 'معاينة الصورة المكبرة'}
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex flex-col bg-canvas/95 backdrop-blur-md p-3 sm:p-5"
    >
      {/* Controls Header */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-nav/95 px-3 py-2 shadow-overlay"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= 0.5}
            aria-label="تصغير الصورة"
            title="تصغير"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content transition-colors hover:border-gold/60 hover:text-gold disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            aria-label="إعادة ضبط التكبير إلى 100%"
            title="إعادة ضبط"
            className="flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-mono font-bold text-gold transition-colors hover:border-gold/60"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= 3}
            aria-label="تكبير الصورة"
            title="تكبير"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content transition-colors hover:border-gold/60 hover:text-gold disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-content-secondary transition-colors hover:border-gold/60 hover:text-gold"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">فتح الأصل</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق معاينة الصورة"
            title="إغلاق"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-canvas text-content-muted transition-colors hover:border-gold/60 hover:text-content"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Zoom Canvas */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-3 flex flex-1 min-h-0 items-center justify-center overflow-auto rounded-2xl border border-line/60 bg-card/40 p-4"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt || 'صورة من الموسوعة'}
          onDoubleClick={toggleDoubleZoom}
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="max-h-full max-w-full cursor-zoom-in rounded-xl border border-line bg-canvas object-contain shadow-overlay transition-transform duration-quick select-none"
        />
      </div>

      {alt && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 rounded-xl border border-line/70 bg-nav/90 px-4 py-2 text-center text-xs font-medium text-content-secondary"
        >
          {alt}
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(lightboxContent, document.body) : null;
}
