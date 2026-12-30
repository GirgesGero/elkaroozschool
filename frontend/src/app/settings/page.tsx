'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { phpApi, PhpApiError } from '@/lib/api/php';
import { useAppTheme, AppTheme, AppAccent } from '@/context/ThemeContext';
import {
  ANDROID_APK_DOWNLOAD_PATH,
  ANDROID_APK_FILENAME,
  APP_DOWNLOAD_PAGE_PATH,
} from '@/lib/mobile/app-download';
import { openPwaInstallPrompt, usePwaInstall } from '@/lib/mobile/pwa-install';
import SmartHeader from '@/components/SmartHeader';
import SmartBottomNav from '@/components/SmartBottomNav';
import GlobalSearchModal from '@/components/GlobalSearchModal';
import UnifiedProfileModal from '@/components/UnifiedProfileModal';
import {
  Settings as SettingsIcon,
  Palette,
  Sun,
  Moon,
  Crown,
  Shield,
  Database,
  Upload,
  BellRing,
  Award,
  BookOpen,
  Users,
  Flame,
  CalendarCheck,
  Lock,
  ChevronLeft,
  User,
  Sliders,
  Laptop,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  RotateCcw,
  Download,
  Smartphone,
} from 'lucide-react';
import type { Profile } from '@/types/database';
import Avatar from '../../components/Avatar';
import CurriculumManagementPanel from '@/components/CurriculumManagementPanel';
import SystemRoleManagementPanel from '@/components/SystemRoleManagementPanel';

type ResetRun = { id: string; backup_id: string; status: string; data_cleared_at: string | null } | null;
type ResetPreview = {
  counts: Record<string, unknown>;
  preserved: string[];
  active_run: ResetRun;
  blockers: Array<{ code: string; count?: number; names?: string[]; paths?: string[] }>;
  storage: {
    local: { known_files: number; blocked_paths: string[] };
    google_drive: { audited: boolean; registered_files: number; unregistered_files: number; unregistered_names: string[] };
  };
  confirmation_phrase: string;
};
type ResetProgress = { run_id: string; status: string; continue?: boolean; message?: string };
type SettingsTab = 'hub' | 'curriculum' | 'account' | 'security';

export default function SettingsPage() {
  const router = useRouter();
  const { theme, accent, setTheme, setAccent } = useAppTheme();
  const { isInstalled, canNativeInstall, promptInstall } = usePwaInstall();
  const [user, setUser] = useState<{ id: string; email?: string | null } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('hub');
  const [resetEmail, setResetEmail] = useState('');
  const [resetAuthPassword, setResetAuthPassword] = useState('');
  const [backupEncryptionPassword, setBackupEncryptionPassword] = useState('');
  const [resetConfirmation, setResetConfirmation] = useState('');
  const [resetPreview, setResetPreview] = useState<ResetPreview | null>(null);
  const [resetBackupId, setResetBackupId] = useState('');
  const [resetRunId, setResetRunId] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  useEffect(() => {
    let explicitTab: SettingsTab | null = null;
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'hub' || t === 'curriculum' || t === 'account' || t === 'security') {
        explicitTab = t;
        setActiveTab(t);
      }
    }

    async function loadUser() {
      setIsLoading(true);
      const supabase = createClient();
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        setUser({ id: authUser.id, email: authUser.email });
        if (authUser.email) setResetEmail(authUser.email);

        const { data: pData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authUser.id)
          .single();

        if (pData) {
          const prof = pData as Profile;
          setProfile(prof);
          if (!explicitTab) {
            setActiveTab(prof.role_id === 'trainee' ? 'account' : 'hub');
          }
        }
      } catch (err) {
        console.error('Settings load error:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadUser();
  }, [router]);

  const isAdminOrSuper = profile?.role_id === 'admin' || profile?.role_id === 'supervisor';
  const isSystemAdmin = profile?.role_id === 'admin';
  const isServant = profile?.role_id === 'servant';
  const isSecretariat = profile?.role_id === 'secretariat';
  const isTrainee = profile?.role_id === 'trainee';

  const resolvedTab: SettingsTab = (() => {
    if (activeTab === 'security' && !isSystemAdmin) return isTrainee ? 'account' : 'hub';
    if ((activeTab === 'hub' || activeTab === 'curriculum') && isTrainee) return 'account';
    return activeTab;
  })();

  const availableTabs: Array<{ id: SettingsTab; label: string; Icon: typeof Sliders }> = [
    ...(!isTrainee
      ? [
          { id: 'hub' as const, label: 'مركز الإدارة السريع', Icon: Sliders },
          { id: 'curriculum' as const, label: 'إدارة المناهج', Icon: BookOpen },
        ]
      : []),
    { id: 'account' as const, label: 'حسابي والمظهر', Icon: User },
    ...(isSystemAdmin ? [{ id: 'security' as const, label: 'الصلاحيات والأمان', Icon: Shield }] : []),
  ];

  const getRoleName = (r: string) => {
    switch (r) {
      case 'admin':
        return 'مدير النظام (Admin)';
      case 'supervisor':
        return 'المشرف (صلاحيات نطاق محدد)';
      case 'servant':
        return 'خادم الفرقة الدراسية';
      case 'secretariat':
        return 'سكرتارية الفرقة الدراسية';
      default:
        return 'طالب بالمدرسة';
    }
  };

  const getGroupName = (gId?: number | null) => {
    if (gId === 1) return 'الفرقة الأولى';
    if (gId === 2) return 'الفرقة الثانية';
    if (gId === 3) return 'الفرقة الثالثة';
    return 'عام / كافة الفرق';
  };

  const reauthenticateForReset = async () => {
    if (!isSystemAdmin || !profile || !resetEmail || !resetAuthPassword) {
      throw new Error('أدخل كلمة مرور حساب المدير الحالي لإعادة المصادقة.');
    }
    if (resetEmail.trim().toLowerCase() !== (user?.email || '').trim().toLowerCase()) {
      setResetError('البريد الإلكتروني لا يطابق الحساب الحالي.');
      throw new Error('البريد الإلكتروني لا يطابق الحساب الحالي.');
    }
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: resetEmail.trim(), password: resetAuthPassword });
    if (error || !data.session || data.user?.id !== profile.id) {
      if (data.session && data.user?.id !== profile.id) await supabase.auth.signOut();
      throw new Error('تعذرت إعادة المصادقة لهذا الحساب. تحقق من كلمة المرور والبريد المرتبط بحساب المدير الحالي.');
    }
    return data.session;
  };

  const loadResetPreview = async (session: Awaited<ReturnType<typeof reauthenticateForReset>>) => {
    const data = await phpApi<ResetPreview>('/system-reset/preview', { session, timeoutMs: 180_000 });
    setResetPreview(data);
    setResetRunId(data.active_run?.id ?? '');
    setResetBackupId(data.active_run?.backup_id ?? '');
    return data;
  };

  const handleResetPreview = async () => {
    setResetBusy(true);
    setResetError('');
    setResetNotice('');
    try {
      const session = await reauthenticateForReset();
      const preview = await loadResetPreview(session);
      setResetNotice(preview.active_run ? 'وُجدت عملية غير مكتملة؛ يمكنك استئنافها بعد مراجعة الحالة.' : 'اكتملت المعاينة. لم تُحذف أو تُعدّل أي بيانات.');
    } catch (error) {
      setResetError(error instanceof PhpApiError ? `${error.message} (${error.code})` : error instanceof Error ? error.message : 'تعذرت معاينة البيانات.');
    } finally {
      setResetAuthPassword('');
      setResetBusy(false);
    }
  };

  const handleResetExecute = async () => {
    if (!resetPreview) {
      setResetError('اعرض المعاينة أولًا قبل التنفيذ.');
      return;
    }
    if (resetPreview.blockers.length > 0) {
      setResetError('لا يمكن التنفيذ قبل معالجة كل موانع التخزين الظاهرة في المعاينة.');
      return;
    }
    if (resetConfirmation !== resetPreview.confirmation_phrase) {
      setResetError('اكتب عبارة التأكيد كما تظهر حرفيًا.');
      return;
    }
    if (!resetRunId && !backupEncryptionPassword) {
      setResetError('أدخل كلمة مرور لتشفير النسخة الاحتياطية الجديدة.');
      return;
    }

    setResetBusy(true);
    setResetError('');
    setResetNotice('');
    try {
      let session = await reauthenticateForReset();
      let runId = resetRunId;
      let backupId = resetBackupId;
      if (!runId) {
        const backup = await phpApi<{ backup_id: string }>('/backup/create', {
          session,
          body: { encryption_password: backupEncryptionPassword, storage_option: 'HOSTINGER' },
          timeoutMs: 300_000,
        });
        backupId = backup.backup_id;
        setResetBackupId(backupId);
        if (!backupId) throw new Error('لم يؤكد الخادم إنشاء نسخة احتياطية صالحة.');
        // The export may take several minutes; refresh auth_time immediately before reset.
        session = await reauthenticateForReset();
      }

      let progress: ResetProgress | null = null;
      for (let batch = 0; batch < 5; batch += 1) {
        progress = await phpApi<ResetProgress>('/system-reset/execute', {
          session,
          body: {
            confirmation: resetPreview.confirmation_phrase,
            ...(runId ? { run_id: runId } : { backup_id: backupId }),
          },
          timeoutMs: 180_000,
        });
        runId = progress.run_id;
        setResetRunId(runId);
        if (progress.status === 'COMPLETE') {
          const supabase = createClient();
          await supabase.auth.signOut();
          router.replace('/login');
          return;
        }
        if (!progress.continue) break;
      }

      if (progress) {
        setResetNotice(`حالة العملية: ${progress.status}. نُفذت دفعة آمنة؛ اضغط «متابعة» لاستكمال ما تبقى.`);
      }
    } catch (error) {
      setResetError(error instanceof PhpApiError ? `${error.message} (${error.code})` : error instanceof Error ? error.message : 'توقفت العملية؛ راجع الحالة وأعد المحاولة.');
    } finally {
      setResetAuthPassword('');
      setBackupEncryptionPassword('');
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-content flex flex-col selection:bg-gold selection:text-content" dir="rtl">
      {/* Smart Header */}
      <SmartHeader
        profile={profile}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenProfile={(id) => setSelectedProfileId(id)}
      />

      {/* Global Search Dialog */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onOpenProfile={(id) => setSelectedProfileId(id)}
      />

      {/* Unified Profile Modal */}
      <UnifiedProfileModal
        profileId={selectedProfileId}
        currentUser={profile}
        onClose={() => setSelectedProfileId(null)}
      />

      {/* Main Settings Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 pb-28 md:pb-12 space-y-6">
        {/* Page Hero Header */}
        <div className="flex items-center gap-3.5 p-5 rounded-3xl bg-gradient-to-r from-canvas via-canvas to-brand/30 border border-gold/30 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-gold/20 border border-gold/40 text-gold flex items-center justify-center shadow-lg shrink-0">
            <SettingsIcon className="w-6 h-6 animate-spin-slow" />
          </div>
          <div>
            <h1 className="text-xl font-black text-content">لوحة الإعدادات والتحكم</h1>
            <p className="text-xs text-content-muted mt-0.5">
              إدارة منظمة حسب الصلاحيات — اختر القسم المطلوب من التبويبات التالية
            </p>
          </div>
        </div>

        {/* Role-Aware Tab Switcher */}
        {profile && (
          <nav
            role="tablist"
            aria-label="أقسام لوحة التحكم"
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-nav/90 p-1.5"
          >
            {availableTabs.map(({ id, label, Icon }) => {
              const selected = resolvedTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(id)}
                  className={`flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    selected
                      ? 'bg-gold text-brand-on font-black shadow-md'
                      : 'text-content-secondary hover:bg-canvas hover:text-content'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Account & Theme Tab */}
        {resolvedTab === 'account' && (
          <div className="space-y-6">
            {isLoading && !profile && (
              <div className="p-6 rounded-3xl border border-line bg-canvas shadow-xl flex items-center justify-center gap-3 text-content-muted text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-gold" />
                <span>جاري تحميل بيانات الحساب والصلاحيات...</span>
              </div>
            )}
            {profile && (
              <section className="relative overflow-hidden rounded-3xl border border-line bg-canvas shadow-xl">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-gold to-transparent" />
                <div className="pointer-events-none absolute -top-24 -left-16 h-56 w-56 rounded-full bg-gold/10 blur-3xl" />

                <div className="relative flex flex-col items-center gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex w-full flex-col items-center gap-4 sm:w-auto sm:flex-row">
                    <div className="relative shrink-0">
                      <div className="absolute inset-0 -m-1.5 rounded-full bg-gold/20 blur-lg" />
                      <div className="relative w-20 h-20 rounded-full bg-gradient-to-tr from-gold via-amber-400 to-warning p-[3px] shadow-lg">
                        <div className="w-full h-full rounded-full bg-nav flex items-center justify-center overflow-hidden">
                          <Avatar
                            src={profile.avatar_url}
                            name={profile.full_name}
                            size={74}
                            rounded="rounded-full"
                            className="w-full h-full"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="text-center sm:text-start">
                      <h3 className="font-extrabold text-xl leading-snug text-content">
                        {profile.full_name}
                      </h3>
                      {profile.username && (
                        <p className="mt-0.5 text-xs text-content-muted" dir="ltr">
                          @{profile.username}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <span className="rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold ring-1 ring-gold/30">
                          {getRoleName(profile.role_id)}
                        </span>
                        <span className="rounded-full bg-info/10 px-2.5 py-1 text-[11px] font-bold text-info ring-1 ring-info/25">
                          {getGroupName(profile.group_id)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedProfileId(profile.id)}
                    className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-gold px-5 py-2.5 text-xs font-black text-brand-on transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto"
                  >
                    تعديل الصورة والبيانات الشخصية
                  </button>
                </div>
              </section>
            )}

            {/* 1. Appearance & Theme Settings */}
            <section className="p-5 rounded-3xl bg-canvas border border-line shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-line/80 pb-3">
                <div className="flex items-center gap-2.5">
                  <Palette className="w-5 h-5 text-gold" />
                  <h2 className="text-sm font-black text-content">المظهر والألوان</h2>
                </div>
                <span className="text-[11px] font-bold text-gold bg-gold/10 px-2.5 py-0.5 rounded-full border border-gold/30">
                  تطبيق مباشر
                </span>
              </div>

              {/* Theme Display Mode Selector */}
              <div>
                <label className="text-xs font-bold text-content-secondary block mb-2.5">وضع العرض</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    onClick={() => setTheme('luxury')}
                    className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                      theme === 'luxury'
                        ? 'bg-gold text-brand-on font-black border-gold shadow-lg shadow-gold/20 scale-[1.02]'
                        : 'bg-canvas text-content-secondary border-line hover:border-line'
                    }`}
                  >
                    <Crown className="w-5 h-5" />
                    <span className="text-xs">الملكي القبطي</span>
                  </button>

                  <button
                    onClick={() => setTheme('dark')}
                    className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                      theme === 'dark'
                        ? 'bg-nav text-content font-black border-line-subtle shadow-lg scale-[1.02]'
                        : 'bg-canvas text-content-secondary border-line hover:border-line'
                    }`}
                  >
                    <Moon className="w-5 h-5" />
                    <span className="text-xs">الداكن الليلي</span>
                  </button>

                  <button
                    onClick={() => setTheme('light')}
                    className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                      theme === 'light'
                        ? 'bg-card text-content font-black border-line-subtle shadow-lg scale-[1.02]'
                        : 'bg-canvas text-content-secondary border-line hover:border-line'
                    }`}
                  >
                    <Sun className="w-5 h-5" />
                    <span className="text-xs">النهاري الفاتح</span>
                  </button>

                  <button
                    onClick={() => setTheme('system')}
                    className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                      theme === 'system'
                        ? 'bg-info text-white font-black border-info shadow-lg scale-[1.02]'
                        : 'bg-canvas text-content-secondary border-line hover:border-line'
                    }`}
                  >
                    <Laptop className="w-5 h-5" />
                    <span className="text-xs">تلقائي (النظام)</span>
                  </button>
                </div>
              </div>

              {/* Accent Color Palette Selector */}
              <div className="pt-2 border-t border-line/80">
                <label className="text-xs font-bold text-content-secondary block mb-2.5">لون التمييز</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAccent('gold')}
                    className={`p-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
                      accent === 'gold'
                        ? 'bg-gold/20 border-gold text-content font-bold shadow-md'
                        : 'bg-canvas border-line text-content-secondary hover:border-line'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-gold shadow-sm shrink-0" />
                    <span className="text-xs">الذهب القبطي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccent('burgundy')}
                    className={`p-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
                      accent === 'burgundy'
                        ? 'bg-brand/30 border-brand text-content font-bold shadow-md'
                        : 'bg-canvas border-line text-content-secondary hover:border-line'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-[#9F1239] shadow-sm shrink-0" />
                    <span className="text-xs">العنابي الكنسي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccent('navy')}
                    className={`p-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
                      accent === 'navy'
                        ? 'bg-info/20 border-info text-content font-bold shadow-md'
                        : 'bg-canvas border-line text-content-secondary hover:border-line'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-[#1D4ED8] shadow-sm shrink-0" />
                    <span className="text-xs">الأزرق النيلي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccent('emerald')}
                    className={`p-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
                      accent === 'emerald'
                        ? 'bg-success/20 border-success text-content font-bold shadow-md'
                        : 'bg-canvas border-line text-content-secondary hover:border-line'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-[#15803D] shadow-sm shrink-0" />
                    <span className="text-xs">الأخضر النخل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccent('amethyst')}
                    className={`p-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
                      accent === 'amethyst'
                        ? 'bg-brand/20 border-purple-500 text-content font-bold shadow-md'
                        : 'bg-canvas border-line text-content-secondary hover:border-line'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-[#9333EA] shadow-sm shrink-0" />
                    <span className="text-xs">البنفسجي الكنسي</span>
                  </button>
                </div>
              </div>
            </section>
            {/* 2. App Installation (Android APK & PWA) Status */}
            <section className="p-5 rounded-3xl bg-canvas border border-line shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-gold/15 border border-gold/30 text-gold shrink-0">
                    <Smartphone className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-content">تطبيق الهاتف (Android APK &amp; PWA)</h2>
                    <p className="text-xs text-content-muted mt-0.5 leading-relaxed">
                      {isInstalled
                        ? 'التطبيق مثبّت ويعمل الآن في وضع التطبيق الكامل على جهازك.'
                        : 'حمّل ملف Android (APK) مباشرةً أو ثبّت المنصة كتطبيق ويب (PWA) لتجربة أسرع وتصفح للموسوعة بدون إنترنت.'}
                    </p>
                  </div>
                </div>
                {isInstalled && (
                  <span className="inline-flex items-center self-start sm:self-center rounded-full bg-success/15 border border-success/30 px-3 py-1 text-xs font-bold text-success shrink-0">
                    مثبّت
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={ANDROID_APK_DOWNLOAD_PATH}
                  download={ANDROID_APK_FILENAME}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl bg-gold px-5 py-2.5 text-xs font-black text-brand-on transition-all hover:brightness-110"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>تحميل ملف Android (APK)</span>
                </a>
                {!isInstalled && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (canNativeInstall) {
                        await promptInstall();
                      } else {
                        openPwaInstallPrompt();
                      }
                    }}
                    className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-5 py-2.5 text-xs font-bold text-gold transition-all hover:bg-gold/20"
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>تثبيت التطبيق الآن</span>
                  </button>
                )}
                <Link
                  href={APP_DOWNLOAD_PAGE_PATH}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-line bg-card px-4 py-2.5 text-xs font-bold text-content hover:bg-card-hover transition-colors"
                >
                  <span>تفاصيل التحميل</span>
                </Link>
              </div>
            </section>
          </div>
        )}

        {resolvedTab === 'curriculum' && profile && !isTrainee && (
          <CurriculumManagementPanel profile={profile} />
        )}

        {resolvedTab === 'security' && isSystemAdmin && profile && (
          <div className="space-y-6">
            <SystemRoleManagementPanel adminId={profile.id} />

            <details className="group rounded-3xl border border-red-500/40 bg-canvas shadow-xl overflow-hidden">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-3 p-5 hover:bg-red-500/5 transition-colors">
                <span className="flex items-center gap-3">
                  <span className="rounded-2xl border border-red-500/30 bg-red-500/10 p-2.5 text-red-400">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-black text-content">منطقة الإجراءات الحرجة: إعادة ضبط بيانات التشغيل</span>
                    <span className="block text-xs text-content-muted mt-0.5">إجراء إداري نهائي يتطلب إعادة مصادقة ونسخة احتياطية مشفرة</span>
                  </span>
                </span>
                <span className="text-xs font-bold text-red-400 shrink-0 group-open:hidden">اضغط للعرض</span>
                <span className="text-xs font-bold text-content-muted shrink-0 hidden group-open:inline">إخفاء</span>
              </summary>

              <section aria-labelledby="system-reset-title" className="space-y-4 border-t border-red-500/20 p-5">
                <div className="min-w-0">
                  <h2 id="system-reset-title" className="text-base font-black text-content">إعادة ضبط بيانات التشغيل</h2>
                  <p className="mt-1 text-xs leading-6 text-content-muted">
                    إجراء إداري نهائي يمسح سجلات التشغيل وحسابات غير المديرين والوسائط المصنفة فقط.
                    تبقى بيانات الكتاب المقدس والمجموعات والصلاحيات وحسابات المديرين والنسخ الاحتياطية.
                  </p>
                </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-sm leading-6 text-content">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
              <p className="flex-1">لا يمكن التراجع عن الحذف. أنشئ النسخة المشفرة ثم نزّلها من مركز النسخ الاحتياطية، وتأكد من إمكانية استعادتها قبل التنفيذ.</p>
              <Link href="/admin/backups" className="self-start sm:self-auto shrink-0 rounded-lg border border-line px-3 py-2 text-xs font-bold text-content hover:border-gold">مركز النسخ الاحتياطية</Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-bold text-content-secondary">
                بريد حساب المدير الحالي
                <input value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} type="email" autoComplete="username" dir="ltr" className="min-h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-content outline-none focus:border-gold" />
              </label>
              <label className="space-y-1.5 text-xs font-bold text-content-secondary">
                كلمة مرور المدير — مطلوبة لإعادة المصادقة
                <input value={resetAuthPassword} onChange={(event) => setResetAuthPassword(event.target.value)} type="password" autoComplete="current-password" className="min-h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-content outline-none focus:border-gold" />
              </label>
            </div>

            <button type="button" onClick={handleResetPreview} disabled={resetBusy || !resetAuthPassword || !isSystemAdmin} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 px-4 text-sm font-bold text-content transition hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50">
              {resetBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
              معاينة النطاق والتحقق من التخزين
            </button>

            {resetPreview && (
              <div className="space-y-3 rounded-2xl border border-line bg-card/60 p-4" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-content">معاينة للقراءة فقط</h3>
                  {resetPreview.active_run && <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-400">عملية مفتوحة: {resetPreview.active_run.status}</span>}
                </div>
                <p className="text-xs leading-5 text-content-muted">لم تُحذف بيانات أثناء المعاينة. تُعرض الأعداد كما استرجعها الخادم من قاعدة البيانات المحلية.</p>
                <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(resetPreview.counts).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-line/70 px-3 py-2 text-xs">
                      <dt className="break-all text-content-muted">{key}</dt><dd className="font-black tabular-nums text-content">{typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs text-content-muted">الملفات المحلية المصنفة: {resetPreview.storage.local.known_files} — ملفات Google Drive المسجلة: {resetPreview.storage.google_drive.registered_files} — غير المسجلة: {resetPreview.storage.google_drive.unregistered_files}.</p>
                {resetPreview.blockers.length > 0 && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-300">
                    <p className="font-black">التنفيذ متوقف حتى معالجة موانع التخزين:</p>
                    <ul className="mt-2 list-inside list-disc space-y-1">
                      {resetPreview.blockers.map((blocker, index) => <li key={`${blocker.code}-${index}`}>{blocker.code}{blocker.paths?.length ? `: ${blocker.paths.join('، ')}` : ''}{blocker.count ? ` (${blocker.count})` : ''}</li>)}
                    </ul>
                  </div>
                )}
                <p className="text-xs text-content-muted">سيُحفظ سجل التدقيق والنسخة الاحتياطية، وتُزال بيانات التشغيل والحسابات ذات الأدوار غير الإدارية. حذف Auth والملفات الخارجية يتم على دفعات قابلة للاستئناف.</p>
              </div>
            )}

            {resetPreview && resetPreview.blockers.length === 0 && (
              <div className="space-y-3 border-t border-line pt-4">
                {!resetRunId && (
                  <label className="block space-y-1.5 text-xs font-bold text-content-secondary">
                    كلمة مرور تشفير النسخة الاحتياطية الجديدة (8 أحرف على الأقل)
                    <input value={backupEncryptionPassword} onChange={(event) => setBackupEncryptionPassword(event.target.value)} type="password" autoComplete="new-password" minLength={8} className="min-h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-content outline-none focus:border-gold" />
                  </label>
                )}
                <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-xs leading-6 text-content-muted">
                  اكتب العبارة التالية حرفيًا لتأكيد الحذف:
                  <code className="mt-1 block select-all font-bold text-red-300" dir="rtl">{resetPreview.confirmation_phrase}</code>
                </div>
                <label className="block space-y-1.5 text-xs font-bold text-content-secondary">
                  عبارة التأكيد
                  <input value={resetConfirmation} onChange={(event) => setResetConfirmation(event.target.value)} autoComplete="off" className="min-h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-content outline-none focus:border-red-400" />
                </label>
                <button type="button" onClick={handleResetExecute} disabled={resetBusy || !resetAuthPassword || resetConfirmation !== resetPreview.confirmation_phrase || (!resetRunId && !backupEncryptionPassword) || resetPreview.blockers.length > 0} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-600 px-4 text-sm font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {resetBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                  {resetRunId ? 'إعادة المصادقة ومتابعة العملية' : 'إعادة المصادقة وإنشاء النسخة ثم بدء الحذف'}
                </button>
                {resetRunId && <p className="break-all text-[11px] text-content-muted">معرّف العملية القابلة للاستئناف: {resetRunId}</p>}
              </div>
            )}

            {resetNotice && <p role="status" className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-content">{resetNotice}</p>}
            {resetError && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{resetError}</p>}
          </section>
            </details>
          </div>
        )}

        {/* Quick Administration & Control Hub Tab */}
        {resolvedTab === 'hub' && profile && !isTrainee && (
          <div className="space-y-6">
        {isAdminOrSuper && (
          <section className="p-5 rounded-3xl bg-canvas border border-gold/30 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-success" />
                <h2 className="text-sm font-black text-content">أدوات إدارة النظام</h2>
              </div>
              <span className="text-[10px] font-black text-success bg-success/10 px-2.5 py-0.5 rounded-full border border-success/30">
                صلاحية كاملة
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Audit Log Hub */}
              <Link
                href="/admin/audit"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-gold/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-gold/10 text-gold group-hover:scale-110 transition-transform">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-gold block">
                      سجل التدقيق الأمني
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      متابعة جميع العمليات الإدارية وتغييرات الصلاحيات والحضور
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform shrink-0" />
              </Link>
              {/* Backups Hub */}
              <Link
                href="/admin/backups"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-success/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-success/10 text-success group-hover:scale-110 transition-transform">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-success block">
                      النسخ الاحتياطي السحابي
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      إنشاء، تحميل، واستعادة أرشيف النظام وقاعدة البيانات وGoogle Drive
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-success transition-transform shrink-0" />
              </Link>

              {/* Data Imports Hub */}
              <Link
                href="/admin/imports"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-info/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-info/10 text-info group-hover:scale-110 transition-transform">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-info block">
                      استيراد وتغذية البيانات
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      استيراد دفعات الطلاب والخدام عبر ملفات Excel وCSV المعتمدة
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-info transition-transform shrink-0" />
              </Link>

              {/* Notifications & Pastoral Dispatch */}
              <Link
                href="/admin/notifications"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-warning/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-warning/10 text-warning group-hover:scale-110 transition-transform">
                    <BellRing className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-warning block">
                      إدارة الإشعارات والافتقاد
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      تعديل رسائل أعياد الميلاد، قوالب الغياب، وبث الآيات اليومية
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-warning transition-transform shrink-0" />
              </Link>

              {/* Group & Secretariat Assignment */}
              <Link
                href="/groups"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-info/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-info/10 text-purple-400 group-hover:scale-110 transition-transform">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-purple-400 block">
                      إدارة الفرق وتعيين السكرتارية
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      قفل جلسات الحضور، توزيع الخدام، وتفويض الصلاحيات
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-purple-400 transition-transform shrink-0" />
              </Link>
            </div>
          </section>
        )}

        {/* ========================================== */}
        {/* SECTION B: Servant & Academic Section Hub  */}
        {/* ========================================== */}
        {(isServant || isAdminOrSuper) && (
          <section className="p-5 rounded-3xl bg-canvas border border-line shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-warning" />
                <h2 className="text-sm font-black text-content">الأقسام الأكاديمية والخدمية</h2>
              </div>
              <span className="text-[10px] font-bold text-warning bg-warning/10 px-2.5 py-0.5 rounded-full border border-warning/30">
                صلاحيات الخدمة
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('curriculum')}
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-warning/50 flex items-start justify-between text-start group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-warning/10 text-warning group-hover:scale-110 transition-transform">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-warning block">
                      إدارة المناهج والمحاضرات
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      إضافة الأيام والمحاضرات والمرفقات ونشرها مباشرة للطلاب
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-warning transition-transform shrink-0" />
              </button>

              <Link
                href="/marathon/manage"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-danger/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-danger/10 text-danger group-hover:scale-110 transition-transform">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-danger block">
                      إدارة أسئلة الماراثون
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      متابعة إجابات وتصحيح ماراثون الآيات الأسبوعي
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-danger transition-transform shrink-0" />
              </Link>

              <Link
                href="/exams"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-info/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-info/10 text-purple-400 group-hover:scale-110 transition-transform">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-purple-400 block">
                      رصد درجات الامتحانات
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      تسجيل درجات الترم والامتحانات النهائية للطلاب
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-purple-400 transition-transform shrink-0" />
              </Link>

              <Link
                href="/trainees"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-cyan-500/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-info/10 text-info group-hover:scale-110 transition-transform">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-info block">
                      سجل طلاب الفرقة والافتقاد
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      عرض بيانات الطلاب والمتابعة الدورية لأب الاعتراف
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-info transition-transform shrink-0" />
              </Link>
            </div>
          </section>
        )}

        {/* ========================================== */}
        {/* SECTION C: Secretariat & Attendance Hub    */}
        {/* ========================================== */}
        {(isSecretariat || isAdminOrSuper || isServant) && (
          <section className="p-5 rounded-3xl bg-canvas border border-line shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <CalendarCheck className="w-5 h-5 text-success" />
                <h2 className="text-sm font-black text-content">أعمال السكرتارية والغياب</h2>
              </div>
              <span className="text-[10px] font-bold text-success bg-success/10 px-2.5 py-0.5 rounded-full border border-success/30">
                إدارة الحضور
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/attendance"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-success/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-success/10 text-success group-hover:scale-110 transition-transform">
                    <CalendarCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-success block">
                      تسجيل الحضور الأسبوعي للفرقة
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      رصد الحضور والغياب المباشر لجلسات يوم الجمعة
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-success transition-transform shrink-0" />
              </Link>
            </div>
          </section>
        )}
          </div>
        )}

        {/* Trainee Quick Shortcuts on Account Tab */}
        {resolvedTab === 'account' && isTrainee && (
          <section className="p-5 rounded-3xl bg-canvas border border-line shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-gold" />
                <h2 className="text-sm font-black text-content">خدمات الطالب</h2>
              </div>
              <span className="text-[10px] font-bold text-gold bg-gold/10 px-2.5 py-0.5 rounded-full border border-gold/30">
                ملفي الدراسي
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/marathon"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-gold/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-danger/10 text-danger group-hover:scale-110 transition-transform">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-gold block">
                      ماراثون الآيات الأسبوعي
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      حل أسئلة الحفظ الأسبوعية ومتابعة تقييمك
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform shrink-0" />
              </Link>

              <Link
                href="/notifications"
                className="p-4 rounded-2xl bg-canvas hover:bg-card border border-line hover:border-gold/50 flex items-start justify-between group transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-warning/10 text-warning group-hover:scale-110 transition-transform">
                    <BellRing className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-content group-hover:text-gold block">
                      تنبيهات ورسائل الافتقاد
                    </span>
                    <span className="text-[11px] text-content-muted mt-0.5 block">
                      متابعة رسائل الافتقاد وأعياد الميلاد وتنبيهات المدرسة
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-content-muted group-hover:text-gold transition-transform shrink-0" />
              </Link>
            </div>
          </section>
        )}
      </main>

      {/* Smart Bottom Navigation */}
      <SmartBottomNav
        profile={profile}
        onOpenProfile={(id) => setSelectedProfileId(id)}
      />
    </div>
  );
}
