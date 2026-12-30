'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import {
  ANDROID_APK_DOWNLOAD_PATH,
  ANDROID_APK_FILENAME,
  APP_DOWNLOAD_PAGE_PATH,
} from '@/lib/mobile/app-download';
import { usePwaInstall } from '@/lib/mobile/pwa-install';

export default function MobileAppInstallBanner() {
  const {
    isReady,
    isMobile,
    isAndroid,
    isInstalled,
    canNativeInstall,
    mode,
    isDismissed,
    isInstalling,
    openGuide,
    setOpenGuide,
    promptInstall,
    dismiss,
  } = usePwaInstall();
  const [showSteps, setShowSteps] = useState(false);

  if (!isReady || isInstalled) return null;

  const shouldShow = openGuide || (!isDismissed && isMobile && mode !== 'hidden');
  if (!shouldShow) return null;

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      await promptInstall();
      return;
    }
    setShowSteps(true);
  };

  const expandedSteps = showSteps || openGuide;

  return (
    <div
      role="region"
      aria-label="تثبيت التطبيق على الهاتف"
      className="fixed inset-x-3 bottom-[4.75rem] lg:bottom-5 z-40 mx-auto max-w-md pb-safe pointer-events-none"
    >
      <div className="pointer-events-auto rounded-2xl border border-gold/30 bg-nav/95 backdrop-blur-xl p-4 shadow-overlay animate-slide-up">
        <div className="flex items-start gap-3">
          <Image
            src="/icons/icon-192x192.png"
            alt="أيقونة مدرسة الكاروز"
            width={44}
            height={44}
            className="h-11 w-11 shrink-0 rounded-xl border border-gold/25 object-cover shadow-md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-content leading-snug">
                  ثبّت تطبيق مدرسة الكاروز
                </h2>
                <p className="mt-0.5 text-xs text-content-muted leading-relaxed">
                  تجربة تطبيق كاملة أسرع وتعمل بدون إنترنت على هاتفك
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSteps(false);
                  dismiss();
                }}
                aria-label="إغلاق رسالة التثبيت"
                className="inline-flex h-11 w-11 -mt-2 -ml-2 shrink-0 items-center justify-center rounded-xl text-content-muted hover:bg-card-hover hover:text-content transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mode === 'native-prompt' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={isInstalling}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-black text-brand-on shadow-md transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{isInstalling ? 'جاري التثبيت...' : 'تثبيت التطبيق'}</span>
                </button>
                {isAndroid && (
                  <a
                    href={ANDROID_APK_DOWNLOAD_PATH}
                    download={ANDROID_APK_FILENAME}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-bold text-gold hover:bg-gold/20 transition-colors"
                  >
                    <Smartphone className="h-4 w-4" />
                    <span>تحميل APK</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={dismiss}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-4 py-2 text-xs font-bold text-content-muted hover:bg-card-hover transition-colors cursor-pointer"
                >
                  لاحقاً
                </button>
              </div>
            )}

            {mode === 'ios-guide' && (
              <div className="mt-3 space-y-2.5">
                {expandedSteps && (
                  <ol className="space-y-2 rounded-xl border border-line-subtle bg-canvas/80 p-3 text-xs text-content">
                    <li className="flex items-center gap-2">
                      <Share className="h-4 w-4 shrink-0 text-gold" />
                      <span>1. اضغط على زر المشاركة (Share) في أسفل المتصفح</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <PlusSquare className="h-4 w-4 shrink-0 text-gold" />
                      <span>2. اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»</span>
                    </li>
                  </ol>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {!expandedSteps && (
                    <button
                      type="button"
                      onClick={() => setShowSteps(true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-black text-brand-on shadow-md transition-opacity hover:opacity-95 cursor-pointer"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>طريقة التثبيت</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowSteps(false);
                      setOpenGuide(false);
                      dismiss();
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-line px-4 py-2 text-xs font-bold text-content-muted hover:bg-card-hover transition-colors cursor-pointer"
                  >
                    {expandedSteps ? 'فهمت' : 'لاحقاً'}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'mobile-browser-guide' || (mode === 'hidden' && openGuide)) && (
              <div className="mt-3 space-y-2.5">
                {mode === 'mobile-browser-guide' && isAndroid ? (
                  <p className="rounded-xl border border-line-subtle bg-canvas/80 p-2.5 text-xs text-content leading-relaxed">
                    حمّل تطبيق Android مباشرةً كملف APK أو من قائمة المتصفح (⋮) اختر «تثبيت التطبيق».
                  </p>
                ) : (
                  <p className="rounded-xl border border-line-subtle bg-canvas/80 p-2.5 text-xs text-content leading-relaxed">
                    من قائمة المتصفح (⋮) اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية» للوصول السريع.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {mode === 'mobile-browser-guide' && isAndroid && (
                    <a
                      href={ANDROID_APK_DOWNLOAD_PATH}
                      download={ANDROID_APK_FILENAME}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-black text-brand-on shadow-md transition-opacity hover:opacity-95"
                    >
                      <Download className="h-4 w-4" />
                      <span>تحميل تطبيق Android (APK)</span>
                    </a>
                  )}
                  {mode === 'hidden' && openGuide && (
                    <Link
                      href={APP_DOWNLOAD_PAGE_PATH}
                      onClick={() => {
                        setOpenGuide(false);
                        dismiss();
                      }}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-black text-brand-on shadow-md transition-opacity hover:opacity-95"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>صفحة تحميل تطبيق الهاتف</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenGuide(false);
                      dismiss();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-4 py-2 text-xs font-bold text-content hover:bg-card-hover transition-colors cursor-pointer"
                  >
                    فهمت
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
