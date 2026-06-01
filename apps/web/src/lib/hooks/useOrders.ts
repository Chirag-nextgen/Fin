'use client';

import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getOrders, OrderFilters } from '@/lib/api/orders';

export function useOrders(filters?: Omit<OrderFilters, 'accountId'>) {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['orders', activeAccountId, filters],
    queryFn: () =>
      getOrders({ ...filters, accountId: activeAccountId ?? undefined }),
    enabled: !!activeAccountId,
    staleTime: 15_000,
  });
}
