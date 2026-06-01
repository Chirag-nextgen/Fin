import { create } from 'zustand';
import { Quote } from '@fin/shared';

interface MarketState {
  quotes: Map<string, Quote>;
  subscriptions: Set<string>;
  updateQuote: (symbol: string, quote: Quote) => void;
  getQuote: (symbol: string) => Quote | undefined;
  addSubscription: (symbol: string) => void;
  removeSubscription: (symbol: string) => void;
  clearSubscriptions: () => void;
}

export const useMarketStore = create<MarketState>()((set, get) => ({
  quotes: new Map(),
  subscriptions: new Set(),

  updateQuote: (symbol, quote) =>
    set((state) => {
      const newQuotes = new Map(state.quotes);
      newQuotes.set(symbol, quote);
      return { quotes: newQuotes };
    }),

  getQuote: (symbol) => get().quotes.get(symbol),

  addSubscription: (symbol) =>
    set((state) => {
      const newSubs = new Set(state.subscriptions);
      newSubs.add(symbol);
      return { subscriptions: newSubs };
    }),

  removeSubscription: (symbol) =>
    set((state) => {
      const newSubs = new Set(state.subscriptions);
      newSubs.delete(symbol);
      return { subscriptions: newSubs };
    }),

  clearSubscriptions: () => set({ subscriptions: new Set() }),
}));
