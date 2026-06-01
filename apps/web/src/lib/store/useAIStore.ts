import { create } from 'zustand';
import { ChatMessage } from '@fin/shared';

interface AIState {
  isOpen: boolean;
  sessionId: string | null;
  messages: ChatMessage[];
  isStreaming: boolean;
  currentSymbol: string | null;
  hasUnread: boolean;

  toggle: () => void;
  open: () => void;
  close: () => void;
  setSessionId: (id: string) => void;
  setSymbol: (symbol: string | null) => void;
  addMessage: (message: ChatMessage) => void;
  appendToLastMessage: (content: string) => void;
  setStreaming: (streaming: boolean) => void;
  clearMessages: () => void;
  markRead: () => void;
}

export const useAIStore = create<AIState>()((set) => ({
  isOpen: false,
  sessionId: null,
  messages: [],
  isStreaming: false,
  currentSymbol: null,
  hasUnread: false,

  toggle: () => set((state) => ({ isOpen: !state.isOpen, hasUnread: state.isOpen ? false : state.hasUnread })),
  open: () => set({ isOpen: true, hasUnread: false }),
  close: () => set({ isOpen: false }),

  setSessionId: (id) => set({ sessionId: id }),
  setSymbol: (symbol) => set({ currentSymbol: symbol }),

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
      hasUnread: !state.isOpen && message.role === 'assistant',
    })),

  appendToLastMessage: (content) =>
    set((state) => {
      const messages = [...state.messages];
      const last = messages[messages.length - 1];
      if (last && last.role === 'assistant') {
        messages[messages.length - 1] = { ...last, content: last.content + content };
      }
      return { messages };
    }),

  setStreaming: (streaming) => set({ isStreaming: streaming }),
  clearMessages: () => set({ messages: [], sessionId: null }),
  markRead: () => set({ hasUnread: false }),
}));
