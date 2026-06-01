'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { Quote, WsOrderUpdate, WsPortfolioUpdate } from '@fin/shared';

type SocketType = {
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off: (event: string, handler?: (...args: unknown[]) => void) => void;
  emit: (event: string, ...args: unknown[]) => void;
  disconnect: () => void;
  connected: boolean;
};

let socketInstance: SocketType | null = null;
let socketPromise: Promise<SocketType> | null = null;

async function getSocket(token: string): Promise<SocketType> {
  if (socketInstance?.connected) return socketInstance;
  if (socketPromise) return socketPromise;

  socketPromise = (async () => {
    const { io } = await import('socket.io-client');
    const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 10,
    }) as unknown as SocketType;

    socketInstance = socket;
    return socket;
  })();

  return socketPromise;
}

export function useWebSocket() {
  const socketRef = useRef<SocketType | null>(null);
  const { accessToken, isAuthenticated } = useAuthStore();
  const { updateQuote } = useMarketStore();
  const { updateAccount } = useAccountStore();
  const queryClient = useQueryClient();
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(async () => {
    if (!isAuthenticated || !accessToken) return;

    try {
      const socket = await getSocket(accessToken);
      socketRef.current = socket;

      socket.on('quote_update', ((...args: unknown[]) => {
        const data = args[0] as { symbol: string; quote: Quote };
        updateQuote(data.symbol, data.quote);
      }) as (...args: unknown[]) => void);

      socket.on('order_update', ((...args: unknown[]) => {
        const data = args[0] as WsOrderUpdate;
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['positions'] });
        if (data.data.status === 'FILLED') {
          queryClient.invalidateQueries({ queryKey: ['accounts'] });
        }
      }) as (...args: unknown[]) => void);

      socket.on('portfolio_update', ((...args: unknown[]) => {
        const data = args[0] as WsPortfolioUpdate;
        queryClient.invalidateQueries({ queryKey: ['positions', data.accountId] });
        updateAccount(data.account);
      }) as (...args: unknown[]) => void);

      socket.on('disconnect', () => {
        reconnectTimer.current = setTimeout(connect, 3000);
      });
    } catch (err) {
      console.error('WebSocket connection error:', err);
      reconnectTimer.current = setTimeout(connect, 5000);
    }
  }, [accessToken, isAuthenticated, updateQuote, updateAccount, queryClient]);

  useEffect(() => {
    if (isAuthenticated && accessToken) {
      connect();
    }

    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [isAuthenticated, accessToken, connect]);

  const subscribeToQuotes = useCallback((symbols: string[]) => {
    if (!socketRef.current) return;
    socketRef.current.emit('subscribe_quotes', { symbols });
  }, []);

  const unsubscribeFromQuotes = useCallback((symbols: string[]) => {
    if (!socketRef.current) return;
    socketRef.current.emit('unsubscribe_quotes', { symbols });
  }, []);

  const subscribeToPortfolio = useCallback((accountId: string) => {
    if (!socketRef.current) return;
    socketRef.current.emit('subscribe_portfolio', { accountId });
  }, []);

  return {
    subscribeToQuotes,
    unsubscribeFromQuotes,
    subscribeToPortfolio,
    isConnected: socketRef.current?.connected ?? false,
  };
}
