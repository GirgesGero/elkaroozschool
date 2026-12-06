import { z } from 'zod';
import type { DelegatedPermission, UserRole } from '@/types/database';

export const DELEGATED_PERMISSIONS = [
  'GRADE_EXAMS',
  'MANAGE_BOOKS',
  'MANAGE_CURRICULUM',
  'MANAGE_LECTURES',
  'MANAGE_MARATHON',
] as const;

export const DelegatedPermissionSchema = z.enum(DELEGATED_PERMISSIONS);

export const UserCapabilitiesSchema = z.object({
  authenticated: z.boolean().default(false),
  user_id: z.string().nullable().default(null),
  role_id: z.enum(['admin', 'supervisor', 'servant', 'secretariat', 'trainee']).nullable().default(null),
  group_id: z.number().int().nullable().default(null),
  is_active: z.boolean().default(false),
  is_system_admin: z.boolean().default(false),
  is_group_secretariat: z.boolean().default(false),
  is_general_secretariat_member: z.boolean().default(false),
  servant_permissions: z.array(DelegatedPermissionSchema).default([]),
  general_secretariat_permissions: z.array(DelegatedPermissionSchema).default([]),
  effective_permissions: z.array(DelegatedPermissionSchema).default([]),
});

export interface UserCapabilitiesDTO {
  authenticated: boolean;
  user_id: string | null;
  role_id: UserRole | null;
  group_id: number | null;
  is_active: boolean;
  is_system_admin: boolean;
  is_group_secretariat: boolean;
  is_general_secretariat_member: boolean;
  servant_permissions: DelegatedPermission[];
  general_secretariat_permissions: DelegatedPermission[];
  effective_permissions: DelegatedPermission[];
}

export const EMPTY_CAPABILITIES: UserCapabilitiesDTO = {
  authenticated: false,
  user_id: null,
  role_id: null,
  group_id: null,
  is_active: false,
  is_system_admin: false,
  is_group_secretariat: false,
  is_general_secretariat_member: false,
  servant_permissions: [],
  general_secretariat_permissions: [],
  effective_permissions: [],
};

/**
 * Normalizes raw JSON returned by public.get_my_capabilities() into a strict DTO.
 */
export function normalizeCapabilities(raw: unknown): UserCapabilitiesDTO {
  const parsed = UserCapabilitiesSchema.safeParse(raw);
  if (!parsed.success) {
    return { ...EMPTY_CAPABILITIES };
  }
  return parsed.data;
}

/**
 * Evaluates whether a user can manage a delegated educational domain
 * (curriculum, lectures, marathons, exams, or books) in a target group.
 * Mirrors SQL helpers can_manage_group_permission / can_manage_curriculum / can_manage_marathon.
 */
export function canManageDomain(
  caps: UserCapabilitiesDTO | null | undefined,
  permission: DelegatedPermission,
  targetGroupId?: number | null
): boolean {
  if (!caps || !caps.authenticated || !caps.is_active) return false;
  if (caps.is_system_admin) return true;
  if (caps.general_secretariat_permissions.includes(permission)) return true;

  if (targetGroupId !== undefined && targetGroupId !== null && caps.group_id !== targetGroupId) {
    return false;
  }

  if (caps.servant_permissions.includes(permission)) {
    return true;
  }

  // Group secretariat inherently co-manages curriculum, lectures, and marathons in their own group
  if (
    caps.is_group_secretariat &&
    (permission === 'MANAGE_CURRICULUM' ||
      permission === 'MANAGE_LECTURES' ||
      permission === 'MANAGE_MARATHON')
  ) {
    return true;
  }

  return false;
}

/**
 * Evaluates whether a user may edit a trainee profile within group scope.
 */
export function canEditTrainee(
  caps: UserCapabilitiesDTO | null | undefined,
  traineeGroupId: number | null | undefined
): boolean {
  if (!caps || !caps.authenticated || !caps.is_active) return false;
  if (caps.is_system_admin) return true;
  if (!caps.is_group_secretariat) return false;
  if (traineeGroupId === undefined || traineeGroupId === null) return false;
  return caps.group_id === traineeGroupId;
}

/**
 * Evaluates whether a user role is permitted to publish feed announcements.
 */
export function canCreatePost(caps: UserCapabilitiesDTO | null | undefined): boolean {
  if (!caps || !caps.authenticated || !caps.is_active) return false;
  return (
    caps.role_id === 'admin' ||
    caps.role_id === 'supervisor' ||
    caps.role_id === 'servant' ||
    caps.role_id === 'secretariat'
  );
}
