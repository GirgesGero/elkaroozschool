'use client';

import React, { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { explainDbError } from '@/lib/errors/db';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  UserPlus,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Users,
  Lock,
  Phone,
  Calendar,
  Church,
  MapPin,
  Shield,
  HeartHandshake,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import type { Profile } from '@/types/database';

function generateInitialPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string, byte: number) => pool[byte % pool.length];

  const bytes = new Uint8Array(Math.max(length, 8));
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  const chars = [
    pick(upper, bytes[0]),
    pick(lower, bytes[1]),
    pick(digits, bytes[2]),
    pick(symbols, bytes[3]),
  ];
  for (let i = 4; i < bytes.length; i++) {
    chars.push(pick(all, bytes[i]));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

interface CreateTraineeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: Profile | null;
  defaultGroupId?: number;
  onTraineeCreated?: (newTrainee: any) => void;
}

export default function CreateTraineeModal({
  isOpen,
  onClose,
  currentUser,
  defaultGroupId = 1,
  onTraineeCreated,
}: CreateTraineeModalProps) {
  const isAdminOrSuper = currentUser?.role_id === 'admin';
  const isSecretariat = currentUser?.role_id === 'secretariat';
  const allowedGroupId = isSecretariat ? (currentUser?.group_id || 1) : defaultGroupId;

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [groupId, setGroupId] = useState<number>(allowedGroupId);
  const [birthDate, setBirthDate] = useState('2005-01-01');
  const [phone, setPhone] = useState('');
  const [confessionFather, setConfessionFather] = useState('');
  const [church, setChurch] = useState('كنيسة مارمرقس بالمنشية');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState(() => generateInitialPassword());
  const [copiedPassword, setCopiedPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const containerRef = useFocusTrap(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setGroupId(isSecretariat ? (currentUser?.group_id || 1) : defaultGroupId);
      setPassword(generateInitialPassword());
      setCopiedPassword(false);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, isSecretariat, currentUser?.group_id, defaultGroupId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    // Form Validations
    const cleanFullName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (!cleanFullName) {
      setErrorMsg('الاسم بالكامل مطلوب.');
      return;
    }

    if (!cleanUsername || cleanUsername.length < 3) {
      setErrorMsg('اسم المستخدم يجب ألا يقل عن 3 أحرف إنجليزية.');
      return;
    }

    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      setErrorMsg('اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام ونقاط فقط بدون مسافات.');
      return;
    }

    if (!birthDate) {
      setErrorMsg('تاريخ الميلاد مطلوب.');
      return;
    }

    const cleanPassword = password.trim();
    if (cleanPassword.length < 8) {
      setErrorMsg('كلمة المرور الابتدائية يجب ألا تقل عن 8 أحرف.');
      return;
    }

    const targetGroup = isSecretariat ? (currentUser?.group_id || 1) : Number(groupId);

    setSaving(true);
    const supabase = createClient();

    try {
      const { data, error } = await supabase.rpc('create_trainee_profile', {
        p_username: cleanUsername,
        p_full_name: cleanFullName,
        p_group_id: targetGroup,
        p_birth_date: birthDate,
        p_phone: phone.trim() || null,
        p_confession_father: confessionFather.trim() || null,
        p_church: church.trim() || null,
        p_address: address.trim() || null,
        p_password: cleanPassword,
      });

      if (error) throw error;
      if (data && (data.success === false || data.status === 'ERROR')) {
        throw new Error(data.message || 'تعذر إنشاء الحساب');
      }

      if (!data || data.success === true || data.status === 'SUCCESS') {
        setSuccessMsg(`تم إنشاء حساب المتدرب ${cleanFullName} بنجاح!`);
        if (onTraineeCreated) {
          onTraineeCreated(data);
        }
        setTimeout(() => {
          onClose();
          // Reset fields
          setFullName('');
          setUsername('');
          setPhone('');
          setConfessionFather('');
          setAddress('');
          setPassword(generateInitialPassword());
          setCopiedPassword(false);
        }, 1200);
      }
    } catch (err: any) {
      setErrorMsg(explainDbError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={containerRef} role="dialog" aria-modal="true" aria-label="إضافة متدرب جديد" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-nav/80 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-3xl shadow-2xl flex flex-col transition-all border my-8"
        style={{
          backgroundColor: 'var(--bg-card, #0e182d)',
          borderColor: 'var(--border-card, #253556)',
          color: 'var(--text-primary, #f8fafc)',
        }}
      >
        {/* Modal Header */}
        <div className="p-5 flex items-center justify-between border-b border-line/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gold/15 border border-gold/30 text-gold">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-content flex items-center gap-2">
                <span>إضافة متدرب جديد</span>
                <Sparkles className="w-3.5 h-3.5 text-gold" />
              </h3>
              <p className="text-xs text-content-muted mt-0.5">
                {isSecretariat
                  ? `تسجيل متدرب جديد في فرقتك (${currentUser?.group_id === 1 ? 'الفرقة الأولى' : currentUser?.group_id === 2 ? 'الفرقة الثانية' : 'الفرقة الثالثة'})`
                  : 'إضافة وتفعيل حساب متدرب جديد في المدرسة'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={saving}
            aria-label="إغلاق النافذة"
            title="إغلاق النافذة"
            className="p-2 rounded-xl bg-nav/80 hover:bg-nav text-content-muted hover:text-content border border-line transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3.5 bg-canvas/70 border border-danger/80 text-danger rounded-2xl text-xs flex items-start gap-2.5 animate-fade-in">
              <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 bg-canvas/70 border border-success/80 text-success rounded-2xl text-xs flex items-center gap-2.5 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">
                الاسم بالكامل <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: كيرلس سمير إبراهيم"
                required
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold"
              />
            </div>

            {/* Username */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">
                اسم المستخدم (Username) <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kyrollos_samir"
                dir="ltr"
                required
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold font-mono text-right"
              />
            </div>

            {/* Group Selection */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary flex items-center justify-between">
                <span>الفرقة الدراسية <span className="text-danger">*</span></span>
                {isSecretariat && (
                  <span className="text-[10px] text-gold font-normal flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>مقفل لفرقتك</span>
                  </span>
                )}
              </label>
              {isSecretariat ? (
                <div className="w-full bg-nav/60 border border-line rounded-xl px-3.5 py-2.5 text-xs text-gold font-bold flex items-center justify-between">
                  <span>{currentUser?.group_id === 1 ? 'الفرقة الأولى' : currentUser?.group_id === 2 ? 'الفرقة الثانية' : 'الفرقة الثالثة'}</span>
                  <Shield className="w-3.5 h-3.5 text-content-muted" />
                </div>
              ) : (
                <select
                  value={groupId}
                  onChange={(e) => setGroupId(Number(e.target.value))}
                  className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-gold font-bold focus:outline-none focus:border-gold"
                >
                  <option value={1}>الفرقة الأولى</option>
                  <option value={2}>الفرقة الثانية</option>
                  <option value={3}>الفرقة الثالثة</option>
                </select>
              )}
            </div>

            {/* Birth Date */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">
                تاريخ الميلاد <span className="text-danger">*</span>
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                required
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold"
              />
            </div>

            {/* Phone Number */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">رقم الهاتف</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01234567890"
                dir="ltr"
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold font-mono text-right"
              />
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">
                كلمة المرور الابتدائية <span className="text-danger">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="كلمة مرور عشوائية (8 خانات فأكثر)"
                  minLength={8}
                  required
                  dir="ltr"
                  className="flex-1 min-w-0 bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold font-mono text-right"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generateInitialPassword());
                    setCopiedPassword(false);
                  }}
                  aria-label="توليد كلمة مرور عشوائية جديدة"
                  title="توليد كلمة مرور جديدة"
                  className="p-2.5 rounded-xl bg-nav border border-line text-content-secondary hover:text-gold hover:border-gold/40 transition-colors shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard?.writeText(password);
                      setCopiedPassword(true);
                      setTimeout(() => setCopiedPassword(false), 2000);
                    } catch {
                      // ignore clipboard unavailability
                    }
                  }}
                  aria-label="نسخ كلمة المرور الابتدائية"
                  title="نسخ كلمة المرور"
                  className="p-2.5 rounded-xl bg-nav border border-line text-content-secondary hover:text-gold hover:border-gold/40 transition-colors shrink-0"
                >
                  {copiedPassword ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Confession Father */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">أب الاعتراف</label>
              <input
                type="text"
                value={confessionFather}
                onChange={(e) => setConfessionFather(e.target.value)}
                placeholder="أبونا القس ..."
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold"
              />
            </div>

            {/* Church */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-secondary block">الكنيسة</label>
              <input
                type="text"
                value={church}
                onChange={(e) => setChurch(e.target.value)}
                placeholder="كنيسة مارمرقس بالمنشية"
                className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold"
              />
            </div>
          </div>

          {/* Address */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-content-secondary block">العنوان / المنطقة</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="الشارع، الحي، المحافظة..."
              className="w-full bg-canvas border border-line rounded-xl px-3.5 py-2.5 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold"
            />
          </div>

          {/* Modal Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line/80">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-nav border border-line text-content-secondary hover:text-content text-xs font-bold transition-all"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gold hover:bg-warning disabled:opacity-50 text-brand-on text-xs font-black transition-all shadow-lg flex items-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري إنشاء الحساب...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>إنشاء حساب المتدرب</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
