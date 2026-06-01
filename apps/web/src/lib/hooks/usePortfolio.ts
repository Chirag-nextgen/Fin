'use client';

import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getPositions, getStats, getPerformance, getAllocation } from '@/lib/api/portfolio';

export function usePositions() {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['positions', activeAccountId],
    queryFn: () => getPositions(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function usePortfolioStats() {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['portfolio-stats', activeAccountId],
    queryFn: () => getStats(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });
}

export function usePortfolioPerformance(period: '1W' | '1M' | '3M' | '1Y' | 'ALL' = '1M') {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['portfolio-performance', activeAccountId, period],
    queryFn: () => getPerformance(activeAccountId!, period),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });
}

export function usePortfolioAllocation() {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['portfolio-allocation', activeAccountId],
    queryFn: () => getAllocation(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });
}
