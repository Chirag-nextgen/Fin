'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { useWebSocket } from '@/lib/websocket/useWebSocket';
import { getQuote } from '@/lib/api/market';
import { Quote } from '@fin/shared';

export function useQuote(symbol: string | null) {
  const { quotes } = useMarketStore();
  const { subscribeToQuotes, unsubscribeFromQuotes } = useWebSocket();

  const { data: fetchedQuote, isLoading } = useQuery({
    queryKey: ['quote', symbol],
    queryFn: () => getQuote(symbol!),
    enabled: !!symbol,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!symbol) return;
    subscribeToQuotes([symbol]);
    return () => {
      unsubscribeFromQuotes([symbol]);
    };
  }, [symbol, subscribeToQuotes, unsubscribeFromQuotes]);

  const liveQuote = symbol ? quotes.get(symbol) : undefined;
  const quote: Quote | undefined = liveQuote ?? fetchedQuote;

  return { quote, isLoading };
}
