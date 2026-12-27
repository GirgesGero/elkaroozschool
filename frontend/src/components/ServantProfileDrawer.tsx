'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { explainDbError } from '@/lib/errors/db';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  X,
  User,
  Phone,
  Calendar,
  Shield,
  BookOpen,
  Trophy,
  Award,
  Layers,
  CheckCircle2,
  AlertCircle,
  Clock,
  UserCheck,
  UserX,
  Edit3,
  Save,
  Loader2,
  Users,
  Briefcase,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import type { Profile, DelegatedPermission } from '@/types/database';
import Avatar from '../components/Avatar';

interface ServantProfileDrawerProps {
  servantId: string | null;
  isOpen: boolean;
  onClose: () => void;
  currentUserProfile: Profile | null;
  onProfileUpdated?: () => void;
}

const DELEGATED_PERMISSIONS_LIST: { id: DelegatedPermission; label: string; desc: string; icon: any }[] = [
  { id: 'MANAGE_LECTURES', label: 'إدارة المحاضرات', desc: 'إضافة وتعديل جدول ومواعيد المحاضرات الأسبوعية', icon: Calendar },
  { id: 'MANAGE_CURRICULUM', label: 'إدارة المناهج', desc: 'رفع وتعديل المناهج الدراسية والترم الأكاديمي', icon: BookOpen },
  { id: 'MANAGE_MARATHON', label: 'إدارة الماراثون', desc: 'إنشاء وإدارة مسابقات الماراثون وتوزيع الأسئلة', icon: Trophy },
  { id: 'GRADE_EXAMS', label: 'درجات وتصحيح الامتحانات', desc: 'رصد وتعديل درجات الامتحانات والتقييمات', icon: Award },
  { id: 'MANAGE_BOOKS', label: 'إدارة الكتب والأبحاث', desc: 'إدارة المكتبة الرقمية العامة ورفع الأبحاث والكتب', icon: Layers },
];

export default function ServantProfileDrawer({
  servantId,
  isOpen,
  onClose,
  currentUserProfile,
  onProfileUpdated,
}: ServantProfileDrawerProps) {
  const [loading, setLoading] = useState(true);
  const [servant, setServant] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<DelegatedPermission[]>([]);
  const [isSecretariat, setIsSecretariat] = useState(false);
  const [groupTraineesCount, setGroupTraineesCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Edit State
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGroupId, setEditGroupId] = useState<number>(1);
  const [isEditing, setIsEditing] = useState(false);

  const isAdminOrSuper = currentUserProfile?.role_id === 'admin';
  const containerRef = useFocusTrap(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || !servantId) return;
    const activeServantId = servantId;
    let cancelled = false;

    async function loadServant() {
      setLoading(true);
      setNotice(null);
      setIsEditing(false);
      const supabase = createClient();

      // 1. Fetch Profile
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', activeServantId).single();
      if (cancelled) return;

      if (prof) {
        const p = prof as Profile;
        setServant(p);
        setEditFullName(p.full_name);
        setEditPhone(p.phone || '');
        setEditGroupId(p.group_id);

        // 2. Fetch Delegated Permissions
        const { data: perms } = await supabase
          .from('servant_permissions')
          .select('permission_id')
          .eq('profile_id', activeServantId);

        if (cancelled) return;
        if (perms) {
          setPermissions(perms.map((item: any) => item.permission_id as DelegatedPermission));
        }

        // 3. Check Secretariat appointment
        const { data: sec } = await supabase
          .from('group_secretariat')
          .select('*')
          .eq('profile_id', activeServantId)
          .eq('group_id', p.group_id)
          .eq('is_active', true)
          .maybeSingle();

        if (cancelled) return;
        setIsSecretariat(!!sec);

        // 4. Group Trainees count
        const { count } = await supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .eq('group_id', p.group_id)
          .eq('role_id', 'trainee')
          .eq('is_active', true);

        if (cancelled) return;
        setGroupTraineesCount(count || 0);
      }
      if (!cancelled) setLoading(false);
    }

    void loadServant();
    return () => {
      cancelled = true;
    };
  }, [isOpen, servantId]);

  const handleTogglePermission = (permId: DelegatedPermission) => {
    if (!isAdminOrSuper) return;
    setPermissions((prev) =>
      prev.includes(permId) ? prev.filter((p) => p !== permId) : [...prev, permId]
    );
  };

  const handleSavePermissions = async () => {
    if (!servantId || !isAdminOrSuper) return;
    setSaving(true);
    setNotice(null);
    const supabase = createClient();

    try {
      if (isEditing) {
        const targetGroup = editGroupId ?? servant?.group_id;
        if (!targetGroup || !servant) throw new Error('بيانات الفرقة غير مكتملة.');
        const { data: saveResult, error: saveError } = await supabase.rpc('update_servant_profile_and_permissions', {
          p_profile_id: servantId,
          p_full_name: editFullName.trim(),
          p_phone: editPhone.trim(),
          p_group_id: targetGroup,
          p_permission_ids: permissions,
        });
        const saveObj = (saveResult && typeof saveResult === 'object' && !Array.isArray(saveResult) ? saveResult : null) as
          | { updated?: boolean }
          | null;
        if (saveError || !saveObj?.updated) throw saveError || new Error('لم يتم حفظ بيانات الخادم.');

        setServant((prev) => (prev ? { ...prev, full_name: editFullName.trim(), phone: editPhone.trim() || null, group_id: targetGroup as any } : null));
        setIsEditing(false);
      } else {
        const { error: replaceError } = await supabase.rpc('replace_servant_permissions', {
          p_profile_id: servantId,
          p_permission_ids: permissions,
        });
        if (replaceError) throw replaceError;
      }

      setNotice({ type: 'success', text: 'تم حفظ صلاحيات وبيانات الخادم بنجاح!' });
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: explainDbError(err) });
    }
    setSaving(false);
  };

  const handleToggleSecretariat = async () => {
    if (!servantId || !isAdminOrSuper || !servant) return;
    setSaving(true);
    setNotice(null);
    const supabase = createClient();

    try {
      if (isSecretariat) {
        // Remove Secretariat
        const { error } = await supabase
          .from('group_secretariat')
          .delete()
          .eq('profile_id', servantId)
          .eq('group_id', servant.group_id);
        if (error) throw error;

        setIsSecretariat(false);
        setNotice({ type: 'success', text: 'تم إزالة صفة السكرتارية عن الخادم.' });
      } else {
        // Appoint as Secretariat (DB trigger enforces limit of 3)
        const { error } = await supabase.from('group_secretariat').insert({
          profile_id: servantId,
          group_id: servant.group_id,
          appointed_by: currentUserProfile?.id,
          is_active: true,
        });

        if (error) throw error;
        setIsSecretariat(true);
        setNotice({ type: 'success', text: 'تم تعيين الخادم كسكرتارية للفرقة بنجاح.' });
      }
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: explainDbError(err) });
    }
    setSaving(false);
  };

  const handleToggleActiveStatus = async () => {
    if (!servantId || !isAdminOrSuper || !servant) return;
    setSaving(true);
    setNotice(null);
    const supabase = createClient();
    const newActive = !servant.is_active;

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_active: newActive })
        .eq('id', servantId)
        .select('id')
        .single();
      if (error) throw error;

      setNotice({
        type: 'success',
        text: newActive ? 'تم تفعيل حساب الخادم بنجاح.' : 'تم إيقاف حساب الخادم.',
      });
      setServant((prev) => (prev ? { ...prev, is_active: newActive } : null));
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: explainDbError(err) });
    }
    setSaving(false);
  };

  if (!isOpen) return null;

  const getGroupName = (gId: number) => {
    if (gId === 1) return 'الفرقة الأولى';
    if (gId === 2) return 'الفرقة الثانية';
    return 'الفرقة الثالثة';
  };

  return (
    <div ref={containerRef} role="dialog" aria-modal="true" aria-label="ملف وصلاحيات الخادم" className="fixed inset-0 z-50 overflow-hidden bg-black/80 backdrop-blur-md animate-fade-in flex justify-end">
      <div
        className="w-full max-w-xl bg-canvas border-r border-gold/30 h-full flex flex-col shadow-2xl shadow-black/80 overflow-hidden animate-slide-in-left relative"
        dir="rtl"
      >
        {/* Ambient Top Glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-gold/10 to-transparent rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="p-4 sm:p-5 bg-canvas/90 border-b border-gold/20 flex flex-wrap gap-2 items-center justify-between sticky top-0 z-20 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-content-muted hover:text-content hover:bg-nav/80 transition-colors border border-transparent hover:border-line"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-black text-lg text-content flex items-center gap-2">
                <span>ملف وصلاحيات الخادم</span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
                  {servant ? getGroupName(servant.group_id) : 'الفرقة'}
                </span>
              </h2>
              <p className="text-xs text-content-muted mt-0.5">إدارة الصلاحيات المفوضة والبيانات التنظيمية</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdminOrSuper && !isEditing && (
              <button
                onClick={() => setIsEditing(true)}
                className="px-3.5 py-1.5 rounded-xl bg-nav hover:bg-nav text-content text-xs font-bold flex items-center gap-1.5 transition-all border border-gold/30 hover:border-gold/60 shadow-sm"
              >
                <Edit3 className="w-3.5 h-3.5 text-gold" />
                <span>تعديل</span>
              </button>
            )}
            {isAdminOrSuper && servant && (
              <button
                onClick={handleToggleActiveStatus}
                disabled={saving}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border shadow-sm ${
                  servant.is_active
                    ? 'bg-danger/10 text-danger border-danger/30 hover:bg-danger/20'
                    : 'bg-success/10 text-success border-success/30 hover:bg-success/20'
                }`}
              >
                {servant.is_active ? (
                  <>
                    <UserX className="w-3.5 h-3.5" />
                    <span>إيقاف</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>تفعيل</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Notice Banner */}
        {notice && (
          <div
            className={`px-4 py-3 text-xs flex items-center justify-between border-b ${
              notice.type === 'success'
                ? 'bg-success/10 text-success border-success/30'
                : 'bg-danger/10 text-danger border-danger/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{notice.text}</span>
            </div>
            <button onClick={() => setNotice(null)} className="text-content-muted hover:text-content">✕</button>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe-plus space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3 text-content-muted">
              <Loader2 className="w-8 h-8 animate-spin text-gold" />
              <p className="text-sm">جاري تحميل بيانات الخادم والصلاحيات...</p>
            </div>
          ) : servant ? (
            <>
              {/* Servant Card */}
              <div className="bg-gradient-to-b from-canvas to-canvas border border-gold/30 rounded-3xl p-5 sm:p-6 relative overflow-hidden backdrop-blur-xl shadow-xl shadow-black/40">
                <div className="flex items-center gap-4">
                  <div className="relative w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-gold/30 via-canvas to-gold/10 border-2 border-gold p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-lg shadow-gold/10">
                    {servant.avatar_url ? (
                      <Avatar src={servant.avatar_url} name={servant.full_name} size={80} />
                    ) : (
                      <User className="w-10 h-10 text-gold" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xl font-black text-content">{servant.full_name}</h3>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          servant.is_active
                            ? 'bg-success/10 text-success border-success/30'
                            : 'bg-danger/10 text-danger border-danger/30'
                        }`}
                      >
                        {servant.is_active ? 'نشط ✓' : 'موقوف ✕'}
                      </span>
                      {isSecretariat && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-info/10 text-purple-300 border border-info/30">
                          عضو سكرتارية
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-content-muted mt-1.5 flex items-center gap-2">
                      <span className="text-gold font-mono">@{servant.username}</span>
                      <span>•</span>
                      <span>{servant.phone || 'بدون هاتف مسجل'}</span>
                    </p>
                  </div>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-2 gap-3 mt-6 pt-5 border-t border-line/80 text-center">
                  <div className="bg-canvas/70 rounded-2xl p-3 border border-line">
                    <span className="block text-content-muted text-xs font-semibold">طلبة الفرقة المتابعون</span>
                    <span className="text-xl font-black text-gold mt-0.5 block">{groupTraineesCount} طالب</span>
                  </div>
                  <div className="bg-canvas/70 rounded-2xl p-3 border border-line">
                    <span className="block text-content-muted text-xs font-semibold">الصلاحيات المفوضة</span>
                    <span className="text-xl font-black text-success mt-0.5 block">{permissions.length} / 5</span>
                  </div>
                </div>
              </div>

              {/* Edit Form (if editing) */}
              {isEditing && (
                <div className="bg-canvas/80 border border-gold/30 rounded-3xl p-5 sm:p-6 space-y-4">
                  <h4 className="text-sm font-bold text-gold flex items-center gap-2">
                    <Edit3 className="w-4 h-4" />
                    <span>تعديل البيانات الأساسية</span>
                  </h4>
                  <div>
                    <label className="block text-xs font-semibold text-content-secondary mb-1">اسم الخادم الكامل</label>
                    <input
                      type="text"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-sm text-content focus:outline-none focus:border-gold"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-content-secondary mb-1">رقم الهاتف</label>
                      <input
                        type="text"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-sm text-content focus:outline-none focus:border-gold"
                        placeholder="01xxxxxxxxx"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-content-secondary mb-1">الفرقة الدراسية (نقل الخادم)</label>
                      <select
                        value={editGroupId}
                        onChange={(e) => setEditGroupId(Number(e.target.value))}
                        className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-sm text-content focus:outline-none focus:border-gold"
                      >
                        <option value={1}>الفرقة الأولى</option>
                        <option value={2}>الفرقة الثانية</option>
                        <option value={3}>الفرقة الثالثة</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Secretariat Management Action */}
              {isAdminOrSuper && (
                <div className="bg-canvas/70 border border-info/30 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <span className="font-black text-sm text-content block">عضوية سكرتارية الفرقة</span>
                    <span className="text-xs text-content-muted mt-0.5 block">
                      {isSecretariat
                        ? 'الخادم معين حالياً كسكرتارية للفرقة وله صلاحيات الرصد وإدارة الحضور.'
                        : 'يمكن تعيين الخادم كسكرتارية للفرقة (بحد أقصى 3 سكرتارية لكل فرقة).'}
                    </span>
                  </div>
                  <button
                    onClick={handleToggleSecretariat}
                    disabled={saving}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shrink-0 shadow-md ${
                      isSecretariat
                        ? 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20'
                        : 'bg-info hover:bg-info text-content'
                    }`}
                  >
                    {isSecretariat ? 'إزالة السكرتارية' : 'تعيين كسكرتارية'}
                  </button>
                </div>
              )}

              {/* Delegated Permissions Matrix */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-content flex items-center gap-2">
                      <Shield className="w-4 h-4 text-gold" />
                      <span>مصفوفة الصلاحيات المفوضة (Independent Permissions)</span>
                    </h4>
                    <p className="text-xs text-content-muted mt-0.5">
                      كل صلاحية مستقلة بذاتها وتمنح الخادم حق إدارة الموديول الخاص بها داخل فرقته.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {DELEGATED_PERMISSIONS_LIST.map((perm) => {
                    const isGranted = permissions.includes(perm.id);
                    const Icon = perm.icon;
                    return (
                      <div
                        key={perm.id}
                        onClick={() => handleTogglePermission(perm.id)}
                        className={`p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                          isAdminOrSuper ? 'cursor-pointer' : ''
                        } ${
                          isGranted
                            ? 'bg-gold/10 border-gold/50 shadow-sm'
                            : 'bg-canvas/40 border-line/80 opacity-60'
                        }`}
                      >
                        <div
                          className={`p-2.5 rounded-xl shrink-0 ${
                            isGranted ? 'bg-gold text-brand-on font-bold' : 'bg-nav text-content-muted'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className={`font-bold text-sm ${isGranted ? 'text-gold' : 'text-content-secondary'}`}>
                              {perm.label}
                            </span>
                            <span
                              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                                isGranted
                                  ? 'bg-success/10 text-success border-success/30'
                                  : 'bg-nav text-content-muted border-line'
                              }`}
                            >
                              {isGranted ? 'مفوضة ✓' : 'غير مفوضة ✕'}
                            </span>
                          </div>
                          <p className="text-xs text-content-muted mt-1">{perm.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons for Admin */}
              {isAdminOrSuper && (
                <div className="pt-4 border-t border-line flex items-center justify-end gap-2.5">
                  <button
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-nav text-content-secondary text-xs font-bold hover:bg-input transition-colors"
                  >
                    إغلاق
                  </button>
                  <button
                    onClick={handleSavePermissions}
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-gold text-brand-on font-black text-xs hover:bg-gold/90 transition-all shadow-lg flex items-center gap-2"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>حفظ الصلاحيات والتعديلات</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-content-muted text-sm">لم يتم العثور على بيانات الخادم.</div>
          )}
        </div>
      </div>
    </div>
  );
}
