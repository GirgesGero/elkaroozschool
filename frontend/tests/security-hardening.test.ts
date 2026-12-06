import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sanitizeInternalPath } from '../src/lib/security/safeUrl';

const FRONTEND_ROOT = process.cwd();
const REPO_ROOT = join(FRONTEND_ROOT, '..');

describe('Safe Internal Path Redirect Sanitization', () => {
  it('accepts legitimate relative app paths with query strings or hashes', () => {
    expect(sanitizeInternalPath('/attendance')).toBe('/attendance');
    expect(sanitizeInternalPath('/groups/1?tab=exams#top')).toBe('/groups/1?tab=exams#top');
    expect(sanitizeInternalPath('  /bible/reader/42  ')).toBe('/bible/reader/42');
  });

  it('rejects open redirects, backslash smuggling, scheme URLs, and control chars', () => {
    expect(sanitizeInternalPath('//evil.com')).toBe('/');
    expect(sanitizeInternalPath('/\\evil.com')).toBe('/');
    expect(sanitizeInternalPath('https://evil.com/phish')).toBe('/');
    expect(sanitizeInternalPath('javascript:alert(1)')).toBe('/');
    expect(sanitizeInternalPath('/login\r\nSet-Cookie: a=b')).toBe('/');
    expect(sanitizeInternalPath('/\t/evil.com')).toBe('/');
    expect(sanitizeInternalPath('')).toBe('/');
    expect(sanitizeInternalPath(null)).toBe('/');
    expect(sanitizeInternalPath('/\\evil.com', '')).toBe('');
  });
});

describe('Security Audit Remediation Invariants', () => {
  it('re-attaches full BEFORE UPDATE profile privilege trigger & tightens create/import RPCs', () => {
    const sql = readFileSync(
      join(REPO_ROOT, 'supabase', 'migrations', '20261206030000_stage4_security_audit_remediation.sql'),
      'utf8'
    );

    expect(sql).toMatch(/CREATE TRIGGER trg_guard_profile_privilege_columns\s+BEFORE UPDATE ON public\.profiles\s+FOR EACH ROW/i);
    expect(sql).toContain('public.is_secretariat_of_group(p_group_id)');
    expect(sql).not.toMatch(/v_caller_role IN \('supervisor', 'servant', 'secretariat'\)/);
    expect(sql).toContain("AND role_id = 'trainee'");
  });

  it('blocks hidden config files & executable scripts in backup extraction and restore', () => {
    const extractor = readFileSync(
      join(REPO_ROOT, 'backend-api', 'src', 'Services', 'ArchiveExtractor.php'),
      'utf8'
    );
    const restore = readFileSync(
      join(REPO_ROOT, 'backend-api', 'src', 'Services', 'AtomicRestoreService.php'),
      'utf8'
    );

    expect(extractor).toContain('isSafeArchiveMember');
    expect(extractor).toContain("str_starts_with($segment, '.')");
    expect(restore).toContain('$item->isLink()');
    expect(restore).toContain("'htaccess'");
    expect(restore).not.toContain("'source_root'");
  });

  it('locks down StorageController upload roles, permissions, and system resource_type spoofing', () => {
    const storageCtrl = readFileSync(
      join(REPO_ROOT, 'backend-api', 'src', 'Controllers', 'StorageController.php'),
      'utf8'
    );

    expect(storageCtrl).toContain("RbacMiddleware::requireRoles($user, ['admin', 'servant', 'secretariat'])");
    expect(storageCtrl).toContain('PERMISSION_REQUIRED');
    expect(storageCtrl).toContain("in_array($rawResourceType, ['BACKUP_ARCHIVE', 'IMPORT_FILE'], true)");
  });

  it('ships Content-Security-Policy with safe object/base/form directives in next.config.mjs', () => {
    const nextConfig = readFileSync(join(FRONTEND_ROOT, 'next.config.mjs'), 'utf8');
    expect(nextConfig).toContain('Content-Security-Policy');
    expect(nextConfig).toContain("object-src 'none'");
    expect(nextConfig).toContain("base-uri 'self'");
  });
});
