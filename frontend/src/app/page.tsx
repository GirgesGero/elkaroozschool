'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchFeedSessionData } from '@/repositories/feed.repo';
import type { FeedPostDTO } from '@/contracts/feed.contract';
import SmartHeader from '@/components/SmartHeader';
import SmartBottomNav from '@/components/SmartBottomNav';
import GlobalSearchModal from '@/components/GlobalSearchModal';
import FeedPostCard from '@/components/FeedPostCard';
import PostComposer from '@/components/PostComposer';
import UnifiedProfileModal from '@/components/UnifiedProfileModal';
import EncyclopediaMindMap from '@/components/Bible/EncyclopediaMindMap';
import {
  BookOpen,
  Flame,
  Award,
  CalendarCheck,
  Music,
  Image as ImageIcon,
  Users,
  Shield,
  Clock,
  Sparkles,
  ChevronLeft,
  MessageCircle,
  UserCheck,
  Upload,
  BellRing,
  Settings,
} from 'lucide-react';
import type { Profile } from '@/types/database';
import Avatar from '../components/Avatar';

export default function FeedPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<FeedPostDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [quickVerse, setQuickVerse] = useState<{ text: string; reference: string }>({
    text: '«أَمَّا أَنَا وَبَيْتِي فَنَعْبُدُ الرَّبَّ»',
    reference: 'يشوع ٢٤: ١٥',
  });

  const fetchSessionAndFeed = useCallback(async () => {
    setIsLoading(true);
    try {
      const payload = await fetchFeedSessionData();
      if (!payload.authenticated) {
        router.push('/login');
        return;
      }
      if (payload.profile) {
        setProfile(payload.profile);
      }
      setPosts(payload.posts);
    } catch (err) {
      console.error('Feed initialization error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchSessionAndFeed();
  }, [fetchSessionAndFeed]);

  const handleOpenProfile = (id: string) => {
    setSelectedProfileId(id);
  };

  const handlePostDeleted = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  return (
    <div className="min-h-screen bg-canvas text-content flex flex-col selection:bg-gold selection:text-content" dir="rtl">
      {/* Smart Scroll Header */}
      <SmartHeader
        profile={profile}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenProfile={handleOpenProfile}
      />

      {/* Global Search Dialog */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onOpenProfile={handleOpenProfile}
      />

      {/* Unified Profile Modal */}
      <UnifiedProfileModal
        profileId={selectedProfileId}
        currentUser={profile}
        onClose={() => setSelectedProfileId(null)}
      />

      {/* Main Responsive Grid Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-4 pb-28 md:pb-12 space-y-5">
        {/* Interactive 11-Section Encyclopedia Mind Map at site start */}
        <EncyclopediaMindMap variant="home" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* RIGHT SIDEBAR (Desktop Only) */}
          <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-20 h-fit">
            {profile && (
              <div className="p-4 rounded-3xl bg-canvas border border-line/80 shadow-xl text-center">
                <div className="relative w-16 h-16 mx-auto rounded-full bg-gradient-to-tr from-gold to-warning p-0.5 shadow-lg mb-2">
                  <div className="w-full h-full rounded-full bg-nav flex items-center justify-center overflow-hidden">
                    <Avatar
                      src={profile.avatar_url}
                      name={profile.full_name}
                      size={64}
                      rounded="rounded-full"
                      className="w-full h-full"
                    />
                  </div>
                </div>
                <h3 className="font-black text-sm text-content">{profile.full_name}</h3>
                <span className="text-[11px] font-bold text-gold block mt-0.5">
                  {profile.role_id === 'admin'
                    ? 'مدير النظام'
                    : profile.role_id === 'supervisor'
                    ? 'المشرف العام'
                    : profile.role_id === 'servant'
                    ? 'خادم الفرقة'
                    : profile.role_id === 'secretariat'
                    ? 'سكرتارية'
                    : 'طالب بالمدرسة'}
                </span>
                <button
                  onClick={() => handleOpenProfile(profile.id)}
                  className="w-full min-h-tap mt-3 py-1.5 rounded-xl bg-nav hover:bg-gold hover:text-brand-on border border-line text-xs font-bold text-brand-on-secondary transition-all"
                >
                  عرض ملفي الشخصي
                </button>
              </div>
            )}

            <div className="p-4 rounded-3xl bg-canvas border border-line/80 shadow-xl space-y-1">
              <span className="text-xs font-black text-gold block px-2 mb-2">الأقسام التعليمية</span>
              <Link
                href="/groups"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <Users className="w-4 h-4 text-info" />
                <span>الفرق والمجموعات</span>
              </Link>
              <Link
                href="/curriculum"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <BookOpen className="w-4 h-4 text-warning" />
                <span>المناهج والمحاضرات</span>
              </Link>
              <Link
                href="/marathon"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <Flame className="w-4 h-4 text-danger" />
                <span>ماراثون الآيات</span>
              </Link>
              <Link
                href="/exams"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <Award className="w-4 h-4 text-purple-400" />
                <span>الامتحانات والتقييم</span>
              </Link>
              <Link
                href="/attendance"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <CalendarCheck className="w-4 h-4 text-success" />
                <span>الغياب والحضور</span>
              </Link>
              <Link
                href="/bible"
                className="flex items-center gap-2.5 p-2.5 rounded-2xl hover:bg-nav/60 text-content-secondary hover:text-content text-xs font-bold transition-all"
              >
                <BookOpen className="w-4 h-4 text-info" />
                <span>الكتاب المقدس</span>
              </Link>
            </div>
          </aside>

          {/* CENTER FEED STREAM */}
          <section className="lg:col-span-6 space-y-4 w-full max-w-3xl lg:max-w-4xl mx-auto">
            <div className="p-4 rounded-3xl bg-gradient-to-l from-gold/10 via-card to-nav border border-gold/30 shadow-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gold/20 border border-gold/40 text-gold flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-editorial text-base font-bold text-content leading-relaxed">{quickVerse.text}</p>
                  <span className="text-[11px] text-gold font-bold mt-0.5 block">{quickVerse.reference}</span>
                </div>
              </div>
            </div>

            {profile && (
              <section
                aria-label="الوصول السريع والإدارة"
                className="rounded-3xl border border-gold/25 bg-card/70 p-4 shadow-lg space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold leading-snug text-content">
                      أهلاً بك، {profile.full_name.split(' ')[0]}
                    </h2>
                    <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-bold text-gold">
                      {profile.role_id === 'admin'
                        ? 'مدير النظام'
                        : profile.role_id === 'supervisor'
                        ? 'مشرف عام'
                        : profile.role_id === 'servant'
                        ? 'خادم'
                        : profile.role_id === 'secretariat'
                        ? 'سكرتارية'
                        : 'طالب'}
                    </span>
                  </div>
                  <Link
                    href={profile.role_id === 'trainee' ? '/settings' : '/settings?tab=hub'}
                    className="inline-flex items-center gap-1 text-xs font-bold text-gold hover:underline"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{profile.role_id === 'trainee' ? 'الإعدادات' : 'لوحة التحكم'}</span>
                  </Link>
                </div>

                {profile.role_id !== 'trainee' ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { href: '/attendance', label: 'رصد الحضور', icon: CalendarCheck, tone: 'text-success' },
                        { href: '/trainees', label: 'سجل المتدربين', icon: UserCheck, tone: 'text-info' },
                        { href: '/groups', label: 'الفرق الدراسية', icon: Users, tone: 'text-gold' },
                        { href: '/curriculum', label: 'إدارة المحاضرات', icon: BookOpen, tone: 'text-warning' },
                        { href: '/exams', label: 'درجات الامتحانات', icon: Award, tone: 'text-purple-400' },
                        {
                          href: profile.role_id === 'admin' ? '/marathon/manage' : '/marathon',
                          label: profile.role_id === 'admin' ? 'إدارة الماراثون' : 'الماراثون',
                          icon: Flame,
                          tone: 'text-danger',
                        },
                      ].map((action) => {
                        const Icon = action.icon;
                        return (
                          <Link
                            key={action.href}
                            href={action.href}
                            className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-line bg-canvas/80 px-3 py-2 text-xs font-bold text-content transition-colors hover:border-gold/50 hover:bg-nav"
                          >
                            <Icon className={`w-4 h-4 shrink-0 ${action.tone}`} aria-hidden="true" />
                            <span className="truncate">{action.label}</span>
                          </Link>
                        );
                      })}
                    </div>

                    {profile.role_id === 'admin' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/70">
                        <Link
                          href="/admin/imports"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-nav/80 px-3 py-1.5 text-[11px] font-bold text-content-secondary hover:border-gold/50 hover:text-content transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5 text-info" aria-hidden="true" />
                          <span>استيراد/تصدير Excel</span>
                        </Link>
                        <Link
                          href="/admin/notifications"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-nav/80 px-3 py-1.5 text-[11px] font-bold text-content-secondary hover:border-gold/50 hover:text-content transition-colors"
                        >
                          <BellRing className="w-3.5 h-3.5 text-warning" aria-hidden="true" />
                          <span>بث إشعار أو آية</span>
                        </Link>
                        <Link
                          href="/admin/backups"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-nav/80 px-3 py-1.5 text-[11px] font-bold text-content-secondary hover:border-gold/50 hover:text-content transition-colors"
                        >
                          <Shield className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                          <span>النسخ الاحتياطي</span>
                        </Link>
                        <Link
                          href="/settings?tab=security"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-nav/80 px-3 py-1.5 text-[11px] font-bold text-content-secondary hover:border-gold/50 hover:text-content transition-colors"
                        >
                          <Shield className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                          <span>الصلاحيات والأدوار</span>
                        </Link>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { href: '/curriculum', label: 'محاضرات فرقتي', icon: BookOpen, tone: 'text-warning' },
                      { href: '/marathon', label: 'ماراثون الأسبوع', icon: Flame, tone: 'text-danger' },
                      { href: '/bible', label: 'الكتاب المقدس', icon: BookOpen, tone: 'text-info' },
                      { href: '/attendance', label: 'حضوري الأسبوعي', icon: CalendarCheck, tone: 'text-success' },
                    ].map((action) => {
                      const Icon = action.icon;
                      return (
                        <Link
                          key={action.href}
                          href={action.href}
                          className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-line bg-canvas/80 px-3 py-2 text-xs font-bold text-content transition-colors hover:border-gold/50 hover:bg-nav"
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${action.tone}`} aria-hidden="true" />
                          <span className="truncate">{action.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            <PostComposer currentUser={profile} onPostCreated={fetchSessionAndFeed} />

            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="p-4 rounded-3xl bg-canvas border border-line animate-pulse space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-nav" />
                      <div className="space-y-1.5">
                        <div className="w-24 h-3 bg-nav rounded" />
                        <div className="w-16 h-2 bg-nav rounded" />
                      </div>
                    </div>
                    <div className="w-full h-12 bg-nav/60 rounded-xl" />
                  </div>
                ))}
              </div>
            ) : posts.length === 0 ? (
              <div className="p-12 rounded-3xl bg-canvas border border-line text-center">
                <MessageCircle className="w-10 h-10 text-content-muted mx-auto mb-2" />
                <h4 className="text-sm font-bold text-content-secondary">لا توجد منشورات حالياً</h4>
                <p className="text-xs text-content-muted mt-1">كن أول من ينشر إعلاناً أو كلمة مباركة للمدرسة</p>
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map((post) => (
                  <FeedPostCard
                    key={post.id}
                    post={post}
                    currentUser={profile}
                    onOpenProfile={handleOpenProfile}
                    onPostDeleted={handlePostDeleted}
                  />
                ))}
              </div>
            )}
          </section>

          {/* LEFT SIDEBAR (Desktop Only) */}
          <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-20 h-fit">
            <div className="p-4 rounded-3xl bg-canvas border border-line/80 shadow-xl space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black text-gold">الفرق الدراسية</span>
                <Link href="/groups" className="text-[11px] text-content-muted hover:text-gold">
                  عرض الكل
                </Link>
              </div>
              <div className="space-y-1.5">
                <Link
                  href="/groups/1"
                  className="p-3 rounded-2xl bg-canvas hover:bg-card border border-line flex items-center justify-between text-xs font-bold text-content transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-400" />
                    <span>الفرقة الأولى</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform" />
                </Link>

                <Link
                  href="/groups/2"
                  className="p-3 rounded-2xl bg-canvas hover:bg-card border border-line flex items-center justify-between text-xs font-bold text-content transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-success" />
                    <span>الفرقة الثانية</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform" />
                </Link>

                <Link
                  href="/groups/3"
                  className="p-3 rounded-2xl bg-canvas hover:bg-card border border-line flex items-center justify-between text-xs font-bold text-content transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-warning" />
                    <span>الفرقة الثالثة</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform" />
                </Link>
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-canvas border border-line/80 shadow-xl space-y-2">
              <span className="text-xs font-black text-gold block px-1">الوسائط السحابية</span>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/mp3"
                  className="p-3 rounded-2xl bg-canvas border border-line hover:border-cyan-500/50 flex flex-col items-center justify-center text-center group transition-all"
                >
                  <Music className="w-5 h-5 text-info mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] font-bold text-content">الصوتيات MP3</span>
                </Link>
                <Link
                  href="/gallery"
                  className="p-3 rounded-2xl bg-canvas border border-line hover:border-warning/50 flex flex-col items-center justify-center text-center group transition-all"
                >
                  <ImageIcon className="w-5 h-5 text-warning mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] font-bold text-content">معرض الصور</span>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Smart Contextual Bottom Navigation */}
      <SmartBottomNav profile={profile} onOpenProfile={handleOpenProfile} />
    </div>
  );
}
