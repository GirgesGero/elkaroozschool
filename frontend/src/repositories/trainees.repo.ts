import { createClient, type TypedSupabaseClient } from '@/lib/supabase/client';
import {
  normalizeTraineeProfileResponse,
  type TraineeFullProfileDTO,
  type UpdateTraineeProfileInputDTO,
} from '@/contracts/trainees.contract';
import type { Profile } from '@/types/database';

export interface CreateTraineePayload {
  username: string;
  fullName: string;
  groupId: number;
  birthDate: string;
  phone: string | null;
  confessionFather: string | null;
  church: string | null;
  address: string | null;
  password: string;
}

export interface TraineeProfileFetchResult {
  profileData: TraineeFullProfileDTO;
  fallbackUsed: boolean;
}

/**
 * Creates a trainee auth user & profile atomically via create_trainee_profile RPC.
 */
export async function createTraineeAccount(
  payload: CreateTraineePayload,
  client: TypedSupabaseClient = createClient()
): Promise<any> {
  const { data, error } = await client.rpc('create_trainee_profile', {
    p_username: payload.username,
    p_full_name: payload.fullName,
    p_group_id: payload.groupId,
    p_birth_date: payload.birthDate,
    p_phone: payload.phone ?? undefined,
    p_confession_father: payload.confessionFather ?? undefined,
    p_church: payload.church ?? undefined,
    p_address: payload.address ?? undefined,
    p_password: payload.password,
  });

  if (error) throw error;
  const result = (data && typeof data === 'object' && !Array.isArray(data) ? data : null) as
    | { success?: boolean; status?: string; message?: string }
    | null;
  if (result && (result.success === false || result.status === 'ERROR')) {
    throw new Error(result.message || 'تعذر إنشاء الحساب');
  }
  return data;
}

/**
 * Loads the full trainee dossier (profile, attendance, exams, marathons),
 * falling back cleanly to basic profile details without fabricating metrics.
 */
export async function fetchTraineeFullProfile(
  traineeId: string,
  client: TypedSupabaseClient = createClient()
): Promise<TraineeProfileFetchResult> {
  const { data, error } = await client.rpc('get_trainee_full_profile', {
    p_trainee_id: traineeId,
  });

  const payload = (data && typeof data === 'object' && !Array.isArray(data) ? data : null) as
    | Record<string, unknown>
    | null;

  if (!error && payload && !payload.error) {
    return {
      profileData: normalizeTraineeProfileResponse(payload),
      fallbackUsed: false,
    };
  }

  const { data: prof } = await client
    .from('profiles')
    .select('*')
    .eq('id', traineeId)
    .single();

  return {
    profileData: {
      profile: (prof as Profile) ?? null,
      attendance: null,
      exams: [],
      marathons: [],
    },
    fallbackUsed: true,
  };
}

/**
 * Updates editable trainee profile fields under RLS + trigger enforcement.
 */
export async function updateTraineeProfile(
  traineeId: string,
  payload: UpdateTraineeProfileInputDTO,
  client: TypedSupabaseClient = createClient()
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update(payload)
    .eq('id', traineeId)
    .select('id')
    .single();

  if (error) throw error;
}

/**
 * Activates or suspends a trainee account (admin-enforced by trigger & RLS).
 */
export async function setTraineeActiveStatus(
  traineeId: string,
  isActive: boolean,
  client: TypedSupabaseClient = createClient()
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', traineeId)
    .select('id')
    .single();

  if (error) throw error;
}
