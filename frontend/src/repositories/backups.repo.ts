import type { Session } from '@supabase/supabase-js';
import { createClient, type TypedSupabaseClient } from '@/lib/supabase/client';
import { normalizeBackupRecord, type BackupRecordDTO } from '@/contracts/backups.contract';
import type { Profile } from '@/types/database';

export interface AdminBackupsContextResult {
  authenticated: boolean;
  isAdmin: boolean;
  profile: Profile | null;
  session: Session | null;
  backups: BackupRecordDTO[];
  error: unknown;
}

/**
 * Loads the current admin profile, active session, and non-deleted backup metadata records.
 */
export async function fetchAdminBackupsContext(
  client: TypedSupabaseClient = createClient()
): Promise<AdminBackupsContextResult> {
  const {
    data: { user },
  } = await client.auth.getUser();

  if (!user) {
    return {
      authenticated: false,
      isAdmin: false,
      profile: null,
      session: null,
      backups: [],
      error: null,
    };
  }

  const { data: userProfile } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (!userProfile || userProfile.role_id !== 'admin') {
    return {
      authenticated: true,
      isAdmin: false,
      profile: (userProfile as Profile) ?? null,
      session: null,
      backups: [],
      error: null,
    };
  }

  const [{ data: sessionData }, { data: records, error }] = await Promise.all([
    client.auth.getSession(),
    client
      .from('backup_records')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
  ]);

  return {
    authenticated: true,
    isAdmin: true,
    profile: userProfile as Profile,
    session: sessionData.session ?? null,
    backups: Array.isArray(records) ? records.map(normalizeBackupRecord) : [],
    error,
  };
}

/**
 * Retrieves the freshest browser auth session for authenticated PHP API calls.
 */
export async function getFreshAuthSession(
  fallback: Session | null = null,
  client: TypedSupabaseClient = createClient()
): Promise<Session | null> {
  const {
    data: { session },
  } = await client.auth.getSession();
  return session || fallback;
}
