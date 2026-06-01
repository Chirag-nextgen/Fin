'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, Bell, Sun, Moon, ChevronDown, LogOut, User, Settings, X } from 'lucide-react';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { searchAssets } from '@/lib/api/market';
import { cn } from '@/lib/utils/cn';
import { formatCurrency } from '@/lib/utils/format';

function SearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: results, isLoading } = useQuery({
    queryKey: ['search', query],
    queryFn: () => searchAssets(query),
    enabled: query.length >= 2,
    staleTime: 10_000,
  });

  const handleSelect = (symbol: string) => {
    router.push(`/trade/${symbol}`);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="relative flex-1 max-w-xs">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 200)}
          placeholder="Search symbol..."
          className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40"
        />
        {query && (
          <button
            onClick={() => { setQuery(''); setOpen(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.length >= 2 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden">
          {isLoading ? (
            <div className="px-3 py-2 text-xs text-gray-500">Searching...</div>
          ) : results?.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-500">No results for "{query}"</div>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {results?.slice(0, 8).map((asset) => (
                <button
                  key={asset.symbol}
                  onClick={() => handleSelect(asset.symbol)}
                  className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-gray-700 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-100">{asset.symbol}</span>
                    <span className="text-xs text-gray-500">{asset.assetClass}</span>
                  </div>
                  <span className="text-sm text-gray-300 tabular-nums">
                    ${parseFloat(asset.last).toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface NotificationItem {
  id: string;
  message: string;
  time: string;
  read: boolean;
}

export function TopNav() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { accounts, activeAccountId, setActiveAccount } = useAccountStore();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const activeAccount = accounts.find((a) => a.id === activeAccountId);

  const notifications: NotificationItem[] = [
    { id: '1', message: 'AAPL order filled at $185.20', time: '2m ago', read: false },
    { id: '2', message: 'Portfolio up 2.4% today', time: '1h ago', read: true },
  ];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  return (
    <header className="fixed top-0 right-0 left-16 lg:left-60 h-16 bg-gray-950/95 backdrop-blur-sm border-b border-gray-800 z-20 flex items-center px-4 gap-4">
      {/* Search */}
      <SearchBar />

      <div className="ml-auto flex items-center gap-2">
        {/* Account selector */}
        {activeAccount && (
          <div className="relative">
            <button
              onClick={() => setShowAccountMenu((v) => !v)}
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-900 border border-gray-700 rounded-lg hover:border-gray-600 transition-colors"
            >
              <div className="text-right">
                <p className="text-xs text-gray-500 leading-none">Account</p>
                <p className="text-sm font-medium text-gray-100 leading-tight mt-0.5">
                  {formatCurrency(activeAccount.cashBalance, activeAccount.currency, true)}
                </p>
              </div>
              <ChevronDown className="h-4 w-4 text-gray-500" />
            </button>

            {showAccountMenu && accounts.length > 1 && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-50 p-1">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    onClick={() => { setActiveAccount(acc.id); setShowAccountMenu(false); }}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors text-left',
                      acc.id === activeAccountId ? 'bg-emerald-500/10 text-emerald-400' : 'hover:bg-gray-700 text-gray-200'
                    )}
                  >
                    <span className="text-sm font-medium">{acc.name}</span>
                    <span className="text-xs tabular-nums">{formatCurrency(acc.cashBalance, acc.currency)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications((v) => !v)}
            className="relative p-2 text-gray-500 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-full mt-1 w-72 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-gray-700">
                <h3 className="text-sm font-semibold text-gray-200">Notifications</h3>
              </div>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'px-4 py-3 border-b border-gray-700/50 last:border-0',
                    !n.read && 'bg-indigo-500/5'
                  )}
                >
                  <p className="text-sm text-gray-200">{n.message}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{n.time}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 text-gray-500 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu((v) => !v)}
            className="flex items-center gap-2 p-1.5 hover:bg-gray-800 rounded-lg transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <span className="text-xs font-bold text-emerald-400">
                {user?.name?.charAt(0) ?? 'U'}
              </span>
            </div>
            <ChevronDown className="h-4 w-4 text-gray-500" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-1 w-52 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-50 p-1">
              <div className="px-3 py-2 border-b border-gray-700 mb-1">
                <p className="text-sm font-medium text-gray-200">{user?.name}</p>
                <p className="text-xs text-gray-500">{user?.email}</p>
              </div>
              <Link
                href="/settings"
                onClick={() => setShowUserMenu(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-gray-700 rounded-lg transition-colors"
              >
                <User className="h-4 w-4" />
                Profile
              </Link>
              <Link
                href="/settings"
                onClick={() => setShowUserMenu(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-gray-700 rounded-lg transition-colors"
              >
                <Settings className="h-4 w-4" />
                Settings
              </Link>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
