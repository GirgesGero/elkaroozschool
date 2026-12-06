import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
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
  client: SupabaseClient = createClient()
): Promise<any> {
  const { data, error } = await client.rpc('create_trainee_profile', {
    p_username: payload.username,
    p_full_name: payload.fullName,
    p_group_id: payload.groupId,
    p_birth_date: payload.birthDate,
    p_phone: payload.phone,
    p_confession_father: payload.confessionFather,
    p_church: payload.church,
    p_address: payload.address,
    p_password: payload.password,
  });

  if (error) throw error;
  if (data && (data.success === false || data.status === 'ERROR')) {
    throw new Error(data.message || 'تعذر إنشاء الحساب');
  }
  return data;
}

/**
 * Loads the full trainee dossier (profile, attendance, exams, marathons),
 * falling back cleanly to basic profile details without fabricating metrics.
 */
export async function fetchTraineeFullProfile(
  traineeId: string,
  client: SupabaseClient = createClient()
): Promise<TraineeProfileFetchResult> {
  const { data, error } = await client.rpc('get_trainee_full_profile', {
    p_trainee_id: traineeId,
  });

  if (!error && data && !data.error) {
    return {
      profileData: normalizeTraineeProfileResponse(data),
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
  client: SupabaseClient = createClient()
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
  client: SupabaseClient = createClient()
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', traineeId)
    .select('id')
    .single();

  if (error) throw error;
}
