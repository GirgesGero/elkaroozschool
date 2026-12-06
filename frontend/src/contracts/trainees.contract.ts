import type { Profile } from '@/types/database';

export interface CreateTraineeInputDTO {
  fullName: string;
  username: string;
  groupId: number;
  birthDate: string;
  phone?: string;
  confessionFather?: string;
  church?: string;
  address?: string;
  password: string;
}

export interface UpdateTraineeProfileInputDTO {
  phone: string | null;
  address: string | null;
  church: string | null;
  confession_father: string | null;
  birth_date: string;
  full_name?: string;
  group_id?: number;
}

export interface TraineeAttendanceRecordDTO {
  id: string;
  session_date: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | string;
  recorded_by_name?: string | null;
}

export interface TraineeAttendanceSummaryDTO {
  total_sessions: number;
  present_count: number;
  absent_count: number;
  late_count: number;
  excused_count: number;
  attendance_rate: number;
  history: TraineeAttendanceRecordDTO[];
}

export interface TraineeExamGradeDTO {
  id: string;
  exam_title: string;
  graded_at: string | null;
  score: number;
  max_grade: number;
  appreciation: string;
}

export interface TraineeMarathonProgressDTO {
  marathon_id: string;
  marathon_title: string;
  status: string;
  verbal_appreciation: string;
  answered_questions: number;
  total_questions: number;
}

export interface TraineeFullProfileDTO {
  profile: Profile | null;
  attendance: TraineeAttendanceSummaryDTO | null;
  exams: TraineeExamGradeDTO[];
  marathons: TraineeMarathonProgressDTO[];
}

/**
 * Generates a high-entropy random initial password using crypto.getRandomValues when available.
 */
export function generateInitialPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string, byte: number) => pool[byte % pool.length];

  const targetLen = Math.max(length, 8);
  const bytes = new Uint8Array(targetLen);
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

/**
 * Validates trainee creation inputs and returns either a user-facing Arabic error or normalized values.
 */
export function validateCreateTraineeInput(input: CreateTraineeInputDTO): {
  valid: boolean;
  error?: string;
  normalized?: {
    fullName: string;
    username: string;
    groupId: number;
    birthDate: string;
    phone: string | null;
    confessionFather: string | null;
    church: string | null;
    address: string | null;
    password: string;
  };
} {
  const cleanFullName = input.fullName.trim();
  const cleanUsername = input.username.trim().toLowerCase();
  const cleanPassword = input.password.trim();

  if (!cleanFullName) {
    return { valid: false, error: 'الاسم بالكامل مطلوب.' };
  }
  if (!cleanUsername || cleanUsername.length < 3) {
    return { valid: false, error: 'اسم المستخدم يجب ألا يقل عن 3 أحرف إنجليزية.' };
  }
  if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
    return {
      valid: false,
      error: 'اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام ونقاط فقط بدون مسافات.',
    };
  }
  if (!input.birthDate) {
    return { valid: false, error: 'تاريخ الميلاد مطلوب.' };
  }
  if (cleanPassword.length < 8) {
    return { valid: false, error: 'كلمة المرور الابتدائية يجب ألا تقل عن 8 أحرف.' };
  }

  return {
    valid: true,
    normalized: {
      fullName: cleanFullName,
      username: cleanUsername,
      groupId: Number(input.groupId) || 1,
      birthDate: input.birthDate,
      phone: input.phone?.trim() || null,
      confessionFather: input.confessionFather?.trim() || null,
      church: input.church?.trim() || null,
      address: input.address?.trim() || null,
      password: cleanPassword,
    },
  };
}

/**
 * Formats ISO dates safely for Arabic RTL UI without returning "Invalid Date".
 */
export function formatSafeArabicDate(
  value: unknown,
  options: Intl.DateTimeFormatOptions
): string {
  if (!value || typeof value !== 'string') return 'غير محدد';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'غير محدد';
  return parsed.toLocaleDateString('ar-EG', options);
}

/**
 * Maps raw SQL get_trainee_full_profile() JSON payload into a strongly-typed DTO.
 */
export function normalizeTraineeProfileResponse(raw: any): TraineeFullProfileDTO {
  const s = raw?.attendance_summary ?? raw?.attendance ?? {};
  const hasAttendance = Boolean(raw?.attendance_summary || raw?.attendance);
  const history = Array.isArray(raw?.attendance_log)
    ? raw.attendance_log
    : Array.isArray(s.history)
    ? s.history
    : [];

  const rawExams = Array.isArray(raw?.exam_grades)
    ? raw.exam_grades
    : Array.isArray(raw?.exams)
    ? raw.exams
    : [];

  const rawMarathons = Array.isArray(raw?.marathon_submissions)
    ? raw.marathon_submissions
    : Array.isArray(raw?.marathons)
    ? raw.marathons
    : [];

  return {
    profile: raw?.profile ?? null,
    attendance: hasAttendance
      ? {
          total_sessions: Number(s.total_sessions ?? 0),
          present_count: Number(s.present ?? s.present_count ?? 0),
          absent_count: Number(s.absent ?? s.absent_count ?? 0),
          late_count: Number(s.late ?? s.late_count ?? 0),
          excused_count: Number(s.excused ?? s.excused_count ?? 0),
          attendance_rate: Number(s.attendance_percentage ?? s.attendance_rate ?? 0),
          history,
        }
      : null,
    exams: rawExams.map((g: any) => ({
      id: String(g.id),
      exam_title: String(g.exam_title ?? ''),
      graded_at: g.graded_at || g.exam_date || null,
      score: Number(g.numeric_score ?? g.score ?? 0),
      max_grade: Number(g.max_score ?? g.max_grade ?? 100),
      appreciation: String(g.appreciation_grade ?? g.appreciation ?? ''),
    })),
    marathons: rawMarathons.map((m: any) => ({
      marathon_id: String(m.marathon_id || m.id),
      marathon_title: String(m.marathon_title ?? ''),
      status: String(m.status || (m.is_submitted ? 'ENDED' : 'PUBLISHED')),
      verbal_appreciation: String(
        m.appreciation_grade ??
          m.verbal_appreciation ??
          (m.is_submitted ? 'مكتمل' : 'قيد الحل')
      ),
      answered_questions: Number(m.answered_questions ?? 0),
      total_questions: Number(m.total_questions ?? 0),
    })),
  };
}
