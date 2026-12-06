'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  canManageDomain,
  EMPTY_CAPABILITIES,
  type UserCapabilitiesDTO,
} from '@/contracts/capabilities.contract';
import { fetchMyCapabilities } from '@/repositories/capabilities.repo';
import type { DelegatedPermission } from '@/types/database';

/**
 * Shared React Query hook providing the caller's resolved authorization capabilities
 * (including General Secretariat cross-group delegations).
 */
export function useCapabilities() {
  const query = useQuery<UserCapabilitiesDTO>({
    queryKey: ['my-capabilities'],
    queryFn: () => fetchMyCapabilities(),
    staleTime: 60_000,
    retry: 1,
  });

  const capabilities = query.data ?? EMPTY_CAPABILITIES;

  const canManage = useCallback(
    (permission: DelegatedPermission, targetGroupId?: number | null) =>
      canManageDomain(capabilities, permission, targetGroupId),
    [capabilities]
  );

  return {
    capabilities,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    canManage,
  };
}
