'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  PlusSquare,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  ANDROID_APK_DOWNLOAD_PATH,
  ANDROID_APK_FILENAME,
  formatFileSizeAr,
  type AppDownloadMeta,
} from '@/lib/mobile/app-download';
import { usePwaInstall } from '@/lib/mobile/pwa-install';

export default function AppDownloadPage() {
  const { isInstalled, canNativeInstall, isInstalling, promptInstall } = usePwaInstall();
  const [meta, setMeta] = useState<AppDownloadMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/app-download?meta=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AppDownloadMeta | null) => {
        if (active && data) {
          setMeta(data);
        }
      })
      .catch(() => {
        // Keep friendly fallback state
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const formattedSize = formatFileSizeAr(meta?.sizeBytes);
  const formattedDate = (() => {
    if (!meta?.updatedAt) return null;
    const d = new Date(meta.updatedAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  })();

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-canvas text-content flex flex-col"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-nav/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/icons/icon-192x192.png"
              alt="شعار مدرسة الكاروز"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-xl border border-gold/30 object-cover"
            />
            <div className="min-w-0">
              <p className="font-editorial text-base font-bold text-content truncate">
                مدرسة الكاروز للكتاب المقدس
              </p>
              <p className="text-[11px] text-content-muted truncate">
                مركز تحميل وتثبيت تطبيق الهاتف
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/bible"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-bold text-content hover:bg-card-hover transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5 text-gold" />
              <span className="hidden sm:inline">الموسوعة</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gold/15 border border-gold/30 px-3 py-2 text-xs font-bold text-gold hover:bg-gold/25 transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>الرئيسية</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12 space-y-8">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-gold/30 bg-card p-6 sm:p-10 shadow-overlay text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl border border-gold/35 bg-canvas p-1 shadow-lg">
            <Image
              src="/icons/icon-192x192.png"
              alt="أيقونة تطبيق مدرسة الكاروز"
              width={72}
              height={72}
              className="h-full w-full rounded-xl object-cover"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1 text-xs font-bold text-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>تطبيق الهاتف الرسمي</span>
          </span>
          <h1 className="mt-4 font-editorial text-3xl sm:text-4xl font-bold text-content leading-tight">
            تطبيق مدرسة الكاروز على هاتفك
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm sm:text-base text-content-muted leading-relaxed">
            حمّل تطبيق Android مباشرةً أو ثبّته فوراً كتطبيق ويب (PWA) على Android وiPhone —
            وجميع تحديثات الموقع والموسوعة الكتابية تصلك تلقائياً دون الحاجة لإعادة التحميل.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs text-content-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas/70 px-3 py-1.5">
              <RefreshCw className="h-3.5 w-3.5 text-gold" />
              تحديثات فورية تلقائية
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas/70 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-gold" />
              اتصال آمن HTTPS
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas/70 px-3 py-1.5">
              <Smartphone className="h-3.5 w-3.5 text-gold" />
              متوافق مع Android وiOS
            </span>
          </div>
        </section>

        {/* Primary Android APK Card */}
        <section className="rounded-3xl border border-gold/35 bg-card p-6 sm:p-8 shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-gold/15 border border-gold/30 px-3 py-1 text-xs font-bold text-gold">
                <Smartphone className="h-3.5 w-3.5" />
                <span>لأجهزة Android (ملف APK مباشر)</span>
              </div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-content">
                تحميل تطبيق Android (APK)
              </h2>
              <p className="text-sm text-content-muted leading-relaxed">
                ملف تثبيت Android رسمي يغلّف المنصة بالكامل بأيقونة المدرسة وشاشة بداية مخصصة
                وزر رجوع ذكي.
              </p>

              <div className="pt-1 text-xs text-content-muted flex flex-wrap items-center gap-x-4 gap-y-1">
                {loadingMeta ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                    جاري التحقق من أحدث إصدار...
                  </span>
                ) : meta?.available ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-success font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      أحدث نسخة جاهزة للتحميل
                    </span>
                    <span>الإصدار: {meta.version}</span>
                    {formattedSize && <span>الحجم: {formattedSize}</span>}
                    {formattedDate && <span>آخر تحديث: {formattedDate}</span>}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-warning font-semibold">
                    <Loader2 className="h-3.5 w-3.5 text-warning" />
                    يتم تجهيز نسخة الـ APK الآن — يمكنك أيضاً استخدام التثبيت الفوري (PWA) أدناه.
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 w-full md:w-auto">
              <a
                href={ANDROID_APK_DOWNLOAD_PATH}
                download={ANDROID_APK_FILENAME}
                className="inline-flex min-h-[48px] w-full md:w-auto items-center justify-center gap-2.5 rounded-2xl bg-gold px-7 py-3.5 text-sm font-black text-brand-on shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Download className="h-5 w-5" />
                <span>تحميل تطبيق Android (APK)</span>
              </a>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3 border-t border-line pt-6">
            <div className="rounded-2xl border border-line bg-canvas/70 p-4">
              <p className="text-xs font-black text-gold mb-1">الخطوة 1</p>
              <p className="text-xs text-content leading-relaxed">
                اضغط زر «تحميل تطبيق Android (APK)» لحفظ ملف التطبيق على هاتفك.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-canvas/70 p-4">
              <p className="text-xs font-black text-gold mb-1">الخطوة 2</p>
              <p className="text-xs text-content leading-relaxed">
                افتح الملف بعد التحميل، واسمح بالتثبيت من هذا المصدر عند ظهور رسالة الأمان.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-canvas/70 p-4">
              <p className="text-xs font-black text-gold mb-1">الخطوة 3</p>
              <p className="text-xs text-content leading-relaxed">
                استمتع بالتطبيق — جميع تحديثات الموقع والموسوعة تصل إليك تلقائياً.
              </p>
            </div>
          </div>
        </section>

        {/* Secondary Cards: PWA + iOS */}
        <section className="grid gap-6 md:grid-cols-2">
          {/* Instant PWA */}
          <div className="rounded-3xl border border-line bg-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-xl font-bold text-content">
                التثبيت الفوري (PWA)
              </h2>
              {isInstalled && (
                <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/15 px-3 py-1 text-xs font-bold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  مثبّت بالفعل
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-content-muted leading-relaxed">
              تثبيت فوري وخفيف بدون تحميل ملف خارجي وبدون تحذيرات مصادر غير معروفة عبر متصفح Chrome أو Edge.
            </p>
            {isInstalled ? (
              <p className="rounded-2xl border border-success/25 bg-success/10 p-3 text-xs text-success font-semibold">
                أنت تستخدم الآن النسخة المثبّتة من تطبيق مدرسة الكاروز.
              </p>
            ) : canNativeInstall ? (
              <button
                type="button"
                onClick={() => void promptInstall()}
                disabled={isInstalling}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-gold/40 bg-gold/15 px-5 py-3 text-xs font-black text-gold hover:bg-gold/25 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>{isInstalling ? 'جاري التثبيت...' : 'تثبيت فوري (PWA)'}</span>
              </button>
            ) : (
              <div className="rounded-2xl border border-line bg-canvas/70 p-3.5 text-xs text-content leading-relaxed">
                افتح قائمة المتصفح (⋮) ثم اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».
              </div>
            )}
          </div>

          {/* iOS Guide */}
          <div className="rounded-3xl border border-line bg-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-content">
              لأجهزة iPhone وiPad (Safari)
            </h2>
            <p className="text-xs sm:text-sm text-content-muted leading-relaxed">
              أضف التطبيق إلى الشاشة الرئيسية ليفتح بملء الشاشة وبأيقونة مدرسة الكاروز مثل أي تطبيق أصلي.
            </p>
            <ol className="space-y-2.5 rounded-2xl border border-line bg-canvas/70 p-4 text-xs text-content">
              <li className="flex items-center gap-2.5">
                <Share className="h-4 w-4 shrink-0 text-gold" />
                <span>1. افتح الموقع في متصفح Safari واضغط على زر المشاركة (Share) بالأسفل.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <PlusSquare className="h-4 w-4 shrink-0 text-gold" />
                <span>2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم اضغط «إضافة».</span>
              </li>
            </ol>
          </div>
        </section>
      </main>
    </div>
  );
}
