import { createClient, type TypedSupabaseClient } from '@/lib/supabase/client';
import {
  EMPTY_CAPABILITIES,
  normalizeCapabilities,
  type UserCapabilitiesDTO,
} from '@/contracts/capabilities.contract';
import type { DelegatedPermission, UserRole } from '@/types/database';

/**
 * Fetches caller capabilities from the authoritative database RPC `get_my_capabilities`.
 * Falls back safely to direct profile/permissions lookup if the RPC is unavailable.
 */
export async function fetchMyCapabilities(
  client: TypedSupabaseClient = createClient()
): Promise<UserCapabilitiesDTO> {
  const { data, error } = await client.rpc('get_my_capabilities');
  if (!error && data) {
    return normalizeCapabilities(data);
  }

  // Graceful fallback (preserves strict fail-closed defaults on errors)
  const { data: authData } = await client.auth.getUser();
  const user = authData?.user;
  if (!user) {
    return { ...EMPTY_CAPABILITIES };
  }

  const [
    { data: profile },
    { data: servantPerms },
    { data: genSecMember },
    { data: genSecPerms },
    { data: groupSec },
  ] = await Promise.all([
    client
      .from('profiles')
      .select('id, role_id, group_id, is_active')
      .eq('id', user.id)
      .is('deleted_at', null)
      .maybeSingle(),
    client.from('servant_permissions').select('permission_id').eq('profile_id', user.id),
    client
      .from('general_secretariat_members')
      .select('profile_id, is_active')
      .eq('profile_id', user.id)
      .eq('is_active', true)
      .maybeSingle(),
    client.from('general_secretariat_permissions').select('permission_id').eq('profile_id', user.id),
    client
      .from('group_secretariat')
      .select('profile_id, is_active')
      .eq('profile_id', user.id)
      .eq('is_active', true)
      .maybeSingle(),
  ]);

  if (!profile || !profile.is_active) {
    return { ...EMPTY_CAPABILITIES, user_id: user.id };
  }

  const isAdmin = profile.role_id === 'admin';
  const isGenSec = Boolean(genSecMember);
  const servantList = (servantPerms || []).map((p: { permission_id: string }) => p.permission_id as DelegatedPermission);
  const genSecList = isGenSec
    ? (genSecPerms || []).map((p: { permission_id: string }) => p.permission_id as DelegatedPermission)
    : [];

  const groupSecImplicit: DelegatedPermission[] = groupSec
    ? ['MANAGE_CURRICULUM', 'MANAGE_LECTURES', 'MANAGE_MARATHON']
    : [];
  const effective = isAdmin
    ? (['GRADE_EXAMS', 'MANAGE_BOOKS', 'MANAGE_CURRICULUM', 'MANAGE_LECTURES', 'MANAGE_MARATHON'] as DelegatedPermission[])
    : Array.from(new Set([...servantList, ...genSecList, ...groupSecImplicit]));

  return normalizeCapabilities({
    authenticated: true,
    user_id: profile.id,
    role_id: profile.role_id as UserRole,
    group_id: profile.group_id,
    is_active: profile.is_active,
    is_system_admin: isAdmin,
    is_group_secretariat: Boolean(groupSec),
    is_general_secretariat_member: isGenSec,
    servant_permissions: servantList,
    general_secretariat_permissions: genSecList,
    effective_permissions: effective,
  });
}
