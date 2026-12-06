import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  canCreatePost,
  canEditTrainee,
  canManageDomain,
  normalizeCapabilities,
} from '../src/contracts/capabilities.contract';
import {
  computeInitialReactions,
  normalizeFeedPost,
} from '../src/contracts/feed.contract';
import {
  formatSafeArabicDate,
  generateInitialPassword,
  normalizeTraineeProfileResponse,
  validateCreateTraineeInput,
} from '../src/contracts/trainees.contract';

const FRONTEND_ROOT = process.cwd();
const SRC_ROOT = join(FRONTEND_ROOT, 'src');

describe('Capabilities Contract (Authorization Truth)', () => {
  it('grants system admin full access across all domains and groups', () => {
    const adminCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-admin',
      role_id: 'admin',
      group_id: 1,
      is_active: true,
      is_system_admin: true,
      effective_permissions: [
        'GRADE_EXAMS',
        'MANAGE_BOOKS',
        'MANAGE_CURRICULUM',
        'MANAGE_LECTURES',
        'MANAGE_MARATHON',
      ],
    });

    expect(canManageDomain(adminCaps, 'MANAGE_CURRICULUM', 3)).toBe(true);
    expect(canManageDomain(adminCaps, 'GRADE_EXAMS', 2)).toBe(true);
    expect(canEditTrainee(adminCaps, 3)).toBe(true);
    expect(canCreatePost(adminCaps)).toBe(true);
  });

  it('allows General Secretariat members cross-group management strictly for delegated permissions', () => {
    const genSecCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-gensec',
      role_id: 'servant',
      group_id: 1,
      is_active: true,
      is_general_secretariat_member: true,
      general_secretariat_permissions: ['MANAGE_CURRICULUM', 'MANAGE_LECTURES'],
      effective_permissions: ['MANAGE_CURRICULUM', 'MANAGE_LECTURES'],
    });

    expect(canManageDomain(genSecCaps, 'MANAGE_CURRICULUM', 2)).toBe(true);
    expect(canManageDomain(genSecCaps, 'MANAGE_LECTURES', 3)).toBe(true);
    expect(canManageDomain(genSecCaps, 'GRADE_EXAMS', 2)).toBe(false);
    expect(canEditTrainee(genSecCaps, 2)).toBe(false);
  });

  it('scopes servants and group secretariat to their own group only', () => {
    const groupSecCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-sec',
      role_id: 'secretariat',
      group_id: 2,
      is_active: true,
      is_group_secretariat: true,
      servant_permissions: ['GRADE_EXAMS'],
      effective_permissions: ['GRADE_EXAMS'],
    });

    expect(canManageDomain(groupSecCaps, 'MANAGE_CURRICULUM', 2)).toBe(true);
    expect(canManageDomain(groupSecCaps, 'MANAGE_CURRICULUM', 1)).toBe(false);
    expect(canManageDomain(groupSecCaps, 'GRADE_EXAMS', 2)).toBe(true);
    expect(canManageDomain(groupSecCaps, 'GRADE_EXAMS', 3)).toBe(false);
    expect(canEditTrainee(groupSecCaps, 2)).toBe(true);
    expect(canEditTrainee(groupSecCaps, 1)).toBe(false);
  });

  it('fails closed when inactive or unauthenticated', () => {
    const inactiveCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-inactive',
      role_id: 'admin',
      is_active: false,
      is_system_admin: true,
    });
    expect(canManageDomain(inactiveCaps, 'MANAGE_CURRICULUM', 1)).toBe(false);
    expect(canCreatePost(null)).toBe(false);
  });

  it('allows active supervisor to publish feed posts and blocks trainees', () => {
    const supervisorCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-sup',
      role_id: 'supervisor',
      group_id: 1,
      is_active: true,
    });
    const traineeCaps = normalizeCapabilities({
      authenticated: true,
      user_id: 'u-trn',
      role_id: 'trainee',
      group_id: 1,
      is_active: true,
    });

    expect(canCreatePost(supervisorCaps)).toBe(true);
    expect(canCreatePost(traineeCaps)).toBe(false);
  });
});

describe('Feed & Trainee Contracts', () => {
  it('normalizes feed posts, active comments, and caller reaction state', () => {
    const normalized = normalizeFeedPost(
      {
        id: 'p-1',
        author_id: 'a-1',
        content_text: 'رسالة تجريبية',
        images_metadata: JSON.stringify(['https://cdn.example.com/1.jpg']),
        reactions_count: 3,
        post_comments: [
          { id: 'c-1', post_id: 'p-1', author_id: 'u-1', comment_text: 'نشط', deleted_at: null },
          { id: 'c-2', post_id: 'p-1', author_id: 'u-2', comment_text: 'محذوف', deleted_at: '2026-01-01' },
        ],
      },
      'PRAY'
    );

    expect(normalized.content).toBe('رسالة تجريبية');
    expect(normalized.images).toEqual(['https://cdn.example.com/1.jpg']);
    expect(normalized.comments).toHaveLength(1);
    expect(normalized.comments[0].id).toBe('c-1');
    expect(computeInitialReactions(normalized)).toEqual({
      likes: 0,
      loves: 2,
      prays: 1,
      userReaction: 'PRAY',
    });
  });

  it('generates valid initial passwords and validates trainee inputs', () => {
    const pw = generateInitialPassword(12);
    expect(pw.length).toBe(12);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/[0-9]/.test(pw)).toBe(true);
    expect(/[!@#$%&*]/.test(pw)).toBe(true);

    const bad = validateCreateTraineeInput({
      fullName: 'كيرلس',
      username: 'invalid space',
      groupId: 1,
      birthDate: '2005-01-01',
      password: pw,
    });
    expect(bad.valid).toBe(false);

    const ok = validateCreateTraineeInput({
      fullName: ' كيرلس سمير ',
      username: ' Kyrollos_1 ',
      groupId: 2,
      birthDate: '2005-01-01',
      password: pw,
    });
    expect(ok.valid).toBe(true);
    expect(ok.normalized?.username).toBe('kyrollos_1');
  });

  it('maps get_trainee_full_profile keys and formats invalid dates safely', () => {
    expect(formatSafeArabicDate('invalid-date', { year: 'numeric' })).toBe('غير محدد');
    const dto = normalizeTraineeProfileResponse({
      profile: { id: 't-1', full_name: 'بيشوي' },
      attendance_summary: { total_sessions: 4, present: 3, absent: 1, late: 0, attendance_percentage: 75 },
      attendance_log: [{ id: 'a-1', session_date: '2026-11-26', status: 'PRESENT' }],
      exam_grades: [{ id: 'e-1', exam_title: 'امتحان', numeric_score: 48, max_score: 50, appreciation_grade: 'ممتاز' }],
      marathon_submissions: [{ marathon_id: 'm-1', marathon_title: 'ماراثون', answered_questions: 5, total_questions: 10, is_submitted: true }],
    });

    expect(dto.attendance?.attendance_rate).toBe(75);
    expect(dto.attendance?.history).toHaveLength(1);
    expect(dto.exams[0].score).toBe(48);
    expect(dto.marathons[0].verbal_appreciation).toBe('مكتمل');
  });
});

describe('Layered Architecture Boundaries', () => {
  it('keeps pure contracts free of transport/Supabase dependencies', () => {
    const contractFiles = readdirSync(join(SRC_ROOT, 'contracts')).filter((f) => f.endsWith('.ts'));
    expect(contractFiles.length).toBeGreaterThanOrEqual(4);

    for (const file of contractFiles) {
      const code = readFileSync(join(SRC_ROOT, 'contracts', file), 'utf8');
      expect(code).not.toMatch(/from\s+['"]@supabase\//);
      expect(code).not.toMatch(/from\s+['"]@\/lib\/supabase\//);
      expect(code).not.toMatch(/\.from\(/);
      expect(code).not.toMatch(/\.rpc\(/);
    }
  });

  it('ensures refactored UI modules delegate DB queries to repositories (zero direct .from/.rpc)', () => {
    const uiFiles = [
      join(SRC_ROOT, 'app', 'page.tsx'),
      join(SRC_ROOT, 'app', 'admin', 'backups', 'page.tsx'),
      join(SRC_ROOT, 'components', 'FeedPostCard.tsx'),
      join(SRC_ROOT, 'components', 'CreateTraineeModal.tsx'),
      join(SRC_ROOT, 'components', 'TraineeProfileDrawer.tsx'),
    ];

    for (const file of uiFiles) {
      const code = readFileSync(file, 'utf8');
      expect(code).not.toMatch(/from\s+['"]@\/lib\/supabase\/client['"]/);
      expect(code).not.toMatch(/\.from\(/);
      expect(code).not.toMatch(/\.rpc\(/);
    }
  });

  it('removes dead self-hosted/client.ts adapter', () => {
    expect(existsSync(join(SRC_ROOT, 'lib', 'self-hosted', 'client.ts'))).toBe(false);
  });
});
