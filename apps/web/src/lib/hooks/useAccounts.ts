'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getAccounts } from '@/lib/api/accounts';

export function useAccounts() {
  const { setAccounts } = useAccountStore();

  const query = useQuery({
    queryKey: ['accounts'],
    queryFn: getAccounts,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (query.data) {
      setAccounts(query.data);
    }
  }, [query.data, setAccounts]);

  return query;
}
