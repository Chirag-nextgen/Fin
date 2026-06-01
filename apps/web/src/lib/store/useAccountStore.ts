import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { VirtualAccount } from '@fin/shared';

interface AccountState {
  accounts: VirtualAccount[];
  activeAccountId: string | null;
  setAccounts: (accounts: VirtualAccount[]) => void;
  setActiveAccount: (id: string) => void;
  updateAccount: (account: VirtualAccount) => void;
  getActiveAccount: () => VirtualAccount | null;
}

export const useAccountStore = create<AccountState>()(
  persist(
    (set, get) => ({
      accounts: [],
      activeAccountId: null,

      setAccounts: (accounts) => {
        const state = get();
        const activeId = state.activeAccountId;
        const newActiveId =
          activeId && accounts.find((a) => a.id === activeId)
            ? activeId
            : accounts[0]?.id ?? null;
        set({ accounts, activeAccountId: newActiveId });
      },

      setActiveAccount: (id) => set({ activeAccountId: id }),

      updateAccount: (account) =>
        set((state) => ({
          accounts: state.accounts.map((a) => (a.id === account.id ? account : a)),
        })),

      getActiveAccount: () => {
        const state = get();
        return state.accounts.find((a) => a.id === state.activeAccountId) ?? null;
      },
    }),
    {
      name: 'fin-account',
      partialize: (state) => ({ activeAccountId: state.activeAccountId }),
    }
  )
);
