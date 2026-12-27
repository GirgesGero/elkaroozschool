'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Avatar from './Avatar';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAppTheme, type AppTheme } from '@/context/ThemeContext';
import NotificationCenter from '@/components/NotificationCenter';
import { useScrollChrome } from '@/hooks/useScrollChrome';
import NavDrawer from '@/components/NavDrawer';
import { canAccessPath } from '@/lib/auth/routeAccess';
import {
  PRIMARY_NAV,
  SECONDARY_NAV,
  ADMIN_NAV,
  isNavActive as navIsActive,
} from '@/lib/navigation';
import {
  Search,
  Sun,
  Moon,
  Crown,
  Sparkles,
  LogOut,
  LayoutGrid,
  ChevronDown,
} from 'lucide-react';
import type { Profile } from '@/types/database';

interface SmartHeaderProps {
  profile: Profile | null;
  onOpenSearch: () => void;
  onOpenProfile: (id: string, role: string) => void;
}

interface ThemeOption {
  id: AppTheme;
  label: string;
  Icon: typeof Sun;
}

/**
 * Every colour here is a CSS variable. The previous version hardcoded
 * `slate-800`, `#c29938` and `slate-900/80` in 20+ places, so the header stayed
 * navy-on-dark in ALL THREE themes — the light theme rendered a dark bar
 * across the top with dark-on-dark text in places.
 *
 * Every icon-only control is >=44px (`.tap-target`) and carries an accessible
 * name, because an icon with no text has no name for a screen reader.
 */
export default function SmartHeader({ profile, onOpenSearch, onOpenProfile }: SmartHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useAppTheme();
  const isVisible = useScrollChrome();
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showSectionsMenu, setShowSectionsMenu] = useState(false);
  const sectionsMenuRef = useRef<HTMLDivElement>(null);

  // Click outside AND Escape both close popover menus
  useEffect(() => {
    if (!showThemeMenu && !showSectionsMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showThemeMenu && themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setShowThemeMenu(false);
      }
      if (showSectionsMenu && sectionsMenuRef.current && !sectionsMenuRef.current.contains(target)) {
        setShowSectionsMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowThemeMenu(false);
        setShowSectionsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showThemeMenu, showSectionsMenu]);

  const handleToggleSections = () => {
    const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
    if (isDesktop) {
      setShowSectionsMenu((v) => !v);
    } else {
      setDrawerOpen(true);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
  };

  const isAdminOrSuper = profile?.role_id === 'admin';
  const isPublicRoute =
    pathname === '/bible' ||
    pathname.startsWith('/bible/') ||
    pathname === '/about' ||
    pathname === '/presentation' ||
    pathname === '/login';

  const THEME_OPTIONS: ThemeOption[] = [
    { id: 'luxury', label: 'الملكي القبطي', Icon: Crown },
    { id: 'dark', label: 'الداكن الليلي', Icon: Moon },
    { id: 'light', label: 'النهاري الفاتح', Icon: Sun },
    { id: 'system', label: 'تلقائي النظام', Icon: Sparkles },
  ];

  const activeThemeOption = THEME_OPTIONS.find((o) => o.id === theme) ?? THEME_OPTIONS[0];
  const ActiveThemeIcon = activeThemeOption.Icon;

  return (
    <>
    <header
      className={`sticky top-0 z-40 w-full max-w-full transition-all duration-300 border-b ${
        isVisible ? 'opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
      }`}
      style={{
        borderColor: 'var(--border-card)',
        boxShadow: 'var(--shadow-card-elevated)',
      }}
      dir="rtl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 backdrop-blur-xl"
        style={{ backgroundColor: 'var(--bg-nav)' }}
      />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-6">
        {/* Right: brand */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link href={profile ? '/' : '/bible'} className="app-card-interactive flex min-w-0 items-center gap-2 sm:gap-2.5 rounded-[14px] px-1 py-1">
            <div
              className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border p-0.5"
              style={{ borderColor: 'var(--brand-gold)', backgroundColor: 'var(--bg-card-hover)' }}
            >
              <Image src="/logo.png" alt="شعار مدرسة الكاروز" fill sizes="40px" className="object-cover rounded-[10px]" />
            </div>
            <div className="min-w-0 text-right">
              <span
                className="block truncate text-[15px] font-extrabold leading-snug transition-colors"
                style={{ color: 'var(--text-primary)' }}
              >
                مدرسة الكاروز
              </span>
              <span className="mt-0.5 hidden sm:block text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                كنيسة مارمرقس بالمنشية
              </span>
            </div>
          </Link>

          {/* Search trigger — 44px tall (was 30px, below tap-target guidance). */}
          <button
            onClick={onOpenSearch}
            className="hidden items-center gap-2 rounded-[12px] border px-3 text-xs transition-colors md:flex md:h-11 md:w-44 xl:w-56"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-card)',
              color: 'var(--text-muted)',
            }}
            aria-label="فتح البحث الشامل"
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--brand-gold)' }} aria-hidden="true" />
            <span className="truncate">ابحث في الكتاب المقدس والتفاسير</span>
          </button>
        </div>

        {/* Centre: primary authenticated destinations OR public guest links (desktop). */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="التنقل الرئيسي">
          {profile ? (
            PRIMARY_NAV.map((item) => {
              const active = navIsActive(item, pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className="flex min-h-[42px] items-center gap-1.5 rounded-[12px] border px-3 text-xs font-bold whitespace-nowrap transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-active-tab)' : 'transparent',
                    borderColor: active ? 'var(--brand-primary)' : 'transparent',
                    color: active ? 'var(--text-active-tab)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className={`h-[17px] w-[17px] shrink-0 ${active ? 'stroke-[2.4]' : ''}`} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })
          ) : isPublicRoute ? (
            [
              { href: '/bible', label: 'الكتاب المقدس' },
              { href: '/about', label: 'عن المدرسة' },
              { href: '/presentation', label: 'العرض التعريفي' },
            ].map((pub) => {
              const active = pathname === pub.href || (pub.href === '/bible' && pathname.startsWith('/bible'));
              return (
                <Link
                  key={pub.href}
                  href={pub.href}
                  aria-current={active ? 'page' : undefined}
                  className="flex min-h-[44px] items-center rounded-[12px] border px-3.5 text-xs font-bold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-active-tab)' : 'transparent',
                    borderColor: active ? 'var(--brand-primary)' : 'transparent',
                    color: active ? 'var(--text-active-tab)' : 'var(--text-secondary)',
                  }}
                >
                  {pub.label}
                </Link>
              );
            })
          ) : null}
        </nav>

        {/* Left: mobile search, theme, overflow, notifications, profile, logout */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button onClick={onOpenSearch} className="tap-target md:hidden" aria-label="بحث" title="بحث">
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Theme quick switcher */}
          <div className="relative" ref={themeMenuRef}>
            <button
              onClick={() => setShowThemeMenu((v) => !v)}
              className="tap-target gap-1"
              aria-label="تغيير المظهر"
              aria-expanded={showThemeMenu}
              aria-haspopup="menu"
              title="تغيير المظهر"
            >
              <ActiveThemeIcon className="h-5 w-5" style={{ color: 'var(--brand-gold)' }} aria-hidden="true" />
              <ChevronDown className="hidden sm:block h-3 w-3" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            {showThemeMenu && (
              <div
                role="menu"
                className="absolute left-0 z-50 mt-2 w-52 overflow-hidden rounded-[14px] border p-1.5"
                style={{
                  backgroundColor: 'var(--bg-card-raised)',
                  borderColor: 'var(--border-card)',
                  boxShadow: 'var(--shadow-overlay)',
                }}
              >
                <div className="app-meta px-3 py-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  المظهر
                </div>
                {THEME_OPTIONS.map(({ id, label, Icon }) => {
                  const selected = theme === id;
                  return (
                    <button
                      key={id}
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setTheme(id);
                        setShowThemeMenu(false);
                      }}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-[12px] px-3 text-sm font-semibold transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--bg-active-tab)' : 'transparent',
                        color: selected ? 'var(--text-active-tab)' : 'var(--text-primary)',
                      }}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                      {selected && <span aria-hidden="true">✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Overflow & Authenticated controls */}
          {profile ? (
            <>
              <div className="relative hidden md:block" ref={sectionsMenuRef}>
                <button
                  onClick={handleToggleSections}
                  className="tap-target gap-1.5 px-2.5"
                  aria-label="كل الأقسام"
                  title="كل الأقسام"
                  aria-expanded={drawerOpen || showSectionsMenu}
                >
                  <LayoutGrid className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline text-xs font-bold whitespace-nowrap">
                    {isAdminOrSuper ? 'الأقسام والإدارة' : 'كل الأقسام'}
                  </span>
                </button>

                {showSectionsMenu && (
                  <div
                    role="menu"
                    className="absolute left-0 z-50 mt-2 w-64 overflow-hidden rounded-[14px] border p-2 shadow-2xl max-h-[80vh] overflow-y-auto"
                    style={{
                      backgroundColor: 'var(--bg-card-raised)',
                      borderColor: 'var(--border-card)',
                      boxShadow: 'var(--shadow-overlay)',
                    }}
                  >
                    <div className="lg:hidden mb-2 pb-2 border-b border-line-subtle space-y-1">
                      <div className="app-meta px-3 py-1.5 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                        التنقل الرئيسي
                      </div>
                      {PRIMARY_NAV.map((item) => {
                        const active = navIsActive(item, pathname);
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setShowSectionsMenu(false)}
                            className="flex min-h-[40px] items-center gap-2.5 rounded-[10px] px-3 text-xs font-semibold transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--bg-active-tab)' : 'transparent',
                              color: active ? 'var(--text-active-tab)' : 'var(--text-primary)',
                            }}
                          >
                            <Icon className="h-4 w-4" style={{ color: active ? 'var(--brand-primary)' : 'var(--text-muted)' }} />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                    <div className="app-meta px-3 py-1.5 text-xs font-bold" style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      أقسام المدرسة
                    </div>
                    <div className="space-y-1 py-1">
                      {SECONDARY_NAV.filter((item) => canAccessPath(profile.role_id, item.href)).map((item) => {
                        const active = navIsActive(item, pathname);
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setShowSectionsMenu(false)}
                            className="flex min-h-[40px] items-center gap-2.5 rounded-[10px] px-3 text-xs font-semibold transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--bg-active-tab)' : 'transparent',
                              color: active ? 'var(--text-active-tab)' : 'var(--text-primary)',
                            }}
                          >
                            <Icon className="h-4 w-4" style={{ color: active ? 'var(--brand-primary)' : 'var(--text-muted)' }} />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>

                    {isAdminOrSuper && (
                      <>
                        <div className="app-meta px-3 pt-3 pb-1 text-xs font-bold" style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                          إدارة النظام
                        </div>
                        <div className="space-y-1 py-1">
                          {ADMIN_NAV.map((item) => {
                            const active = navIsActive(item, pathname);
                            const Icon = item.icon;
                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setShowSectionsMenu(false)}
                                className="flex min-h-[40px] items-center gap-2.5 rounded-[10px] px-3 text-xs font-semibold transition-colors"
                                style={{
                                  backgroundColor: active ? 'var(--bg-active-tab)' : 'transparent',
                                  color: active ? 'var(--text-active-tab)' : 'var(--text-primary)',
                                }}
                              >
                                <Icon className="h-4 w-4" style={{ color: active ? 'var(--brand-primary)' : 'var(--text-muted)' }} />
                                <span>{item.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <NotificationCenter />

              {/* Profile capsule */}
              <button
                onClick={() => onOpenProfile(profile.id, profile.role_id)}
                className="hidden sm:flex min-h-[44px] items-center gap-2 rounded-full border py-1 pr-1 pl-3 transition-colors"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-card)' }}
              >
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-extrabold"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-text)' }}
                >
                  {profile.avatar_url ? (
                    <Avatar src={profile.avatar_url} name={profile.full_name} size={28} rounded="rounded-full" />
                  ) : (
                    profile.full_name.charAt(0)
                  )}
                </div>
                <span
                  className="hidden max-w-[90px] truncate text-xs font-bold sm:inline"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {profile.full_name.split(' ')[0]}
                </span>
              </button>

              <button
                onClick={handleLogout}
                className="tap-target"
                style={{ color: 'var(--color-danger)' }}
                title="تسجيل الخروج"
                aria-label="تسجيل الخروج"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          ) : isPublicRoute ? (
            <Link
              href="/login"
              className="flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-bold transition-colors"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-text)',
              }}
            >
              تسجيل الدخول
            </Link>
          ) : (
            <div
              aria-hidden="true"
              className="h-9 w-20 rounded-full animate-pulse"
              style={{ backgroundColor: 'var(--bg-input)' }}
            />
          )}
        </div>
      </div>
    </header>

      {profile && (
        <NavDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          canAdmin={!!isAdminOrSuper}
          userRole={profile.role_id}
          onOpenProfile={() => onOpenProfile(profile.id, profile.role_id)}
        />
      )}
    </>
  );
}
