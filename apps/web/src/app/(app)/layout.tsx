'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { useUIStore } from '@/lib/store/useUIStore';
import { useQuery } from '@tanstack/react-query';
import { getAccounts } from '@/lib/api/accounts';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopNav } from '@/components/layout/TopNav';
import { AIPanel } from '@/components/ai/AIPanel';
import { AIButton } from '@/components/ai/AIButton';
import { cn } from '@/lib/utils/cn';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const { setAccounts, setActiveAccount, activeAccountId } = useAccountStore();
  const { sidebarCollapsed } = useUIStore();

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: getAccounts,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, router]);

  useEffect(() => {
    if (accounts.length > 0) {
      setAccounts(accounts);
      if (!activeAccountId) {
        setActiveAccount(accounts[0].id);
      }
    }
  }, [accounts, activeAccountId, setAccounts, setActiveAccount]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-gray-400">
          <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <Sidebar />
      <TopNav />
      <main
        className={cn(
          'min-h-screen pt-16 transition-all duration-300',
          sidebarCollapsed ? 'pl-16' : 'pl-60'
        )}
      >
        <div className="p-6">{children}</div>
      </main>
      <AIPanel />
      <AIButton />
    </div>
  );
}
