'use client';

import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getOrders } from '@/lib/api/orders';

interface OrderFilters {
  status?: string;
  page?: number;
  pageSize?: number;
}

export function useOrders(filters?: OrderFilters) {
  const { activeAccountId } = useAccountStore();

  return useQuery({
    queryKey: ['orders', activeAccountId, filters],
    queryFn: () =>
      getOrders(
        activeAccountId ?? undefined,
        filters?.status,
        filters?.page ?? 1,
        filters?.pageSize ?? 20,
      ),
    enabled: !!activeAccountId,
    staleTime: 15_000,
  });
}
