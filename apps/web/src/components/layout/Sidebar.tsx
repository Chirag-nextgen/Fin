'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  TrendingUp,
  CandlestickChart,
  PieChart,
  ClipboardList,
  Star,
  Settings,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { useUIStore } from '@/lib/store/useUIStore';
import { cn } from '@/lib/utils/cn';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/markets', label: 'Markets', icon: TrendingUp },
  { href: '/trade/AAPL', label: 'Trade', icon: CandlestickChart },
  { href: '/portfolio', label: 'Portfolio', icon: PieChart },
  { href: '/orders', label: 'Orders', icon: ClipboardList },
  { href: '/watchlists', label: 'Watchlists', icon: Star },
  { href: '/settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();
  const { sidebarCollapsed, toggleSidebar } = useUIStore();

  const isActive = (href: string) => {
    if (href === '/trade/AAPL') return pathname.startsWith('/trade');
    return pathname === href || pathname.startsWith(href + '/');
  };

  return (
    <motion.aside
      className={cn(
        'fixed left-0 top-0 bottom-0 z-30',
        'bg-gray-950 border-r border-gray-800',
        'flex flex-col',
        'sidebar-scroll overflow-y-auto overflow-x-hidden',
        className
      )}
      animate={{ width: sidebarCollapsed ? 64 : 240 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
    >
      {/* Logo */}
      <div className="flex items-center h-16 px-4 border-b border-gray-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0">
            <Zap className="h-4 w-4 text-emerald-400" />
          </div>
          <AnimatePresence>
            {!sidebarCollapsed && (
              <motion.span
                className="text-base font-bold gradient-text"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.2 }}
              >
                Fin
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-4 space-y-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href === '/trade/AAPL' ? '/trade/AAPL' : href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-2.5 py-2.5',
                'transition-all duration-150 group relative',
                active
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'text-gray-500 hover:text-gray-200 hover:bg-gray-900'
              )}
            >
              {active && (
                <motion.div
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-emerald-400 rounded-r-full"
                  layoutId="sidebar-active"
                />
              )}
              <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-emerald-400' : 'text-gray-500 group-hover:text-gray-300')} />
              <AnimatePresence>
                {!sidebarCollapsed && (
                  <motion.span
                    className="text-sm font-medium whitespace-nowrap overflow-hidden"
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {label}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          );
        })}
      </nav>

      {/* Collapse button */}
      <div className="px-2 pb-4 border-t border-gray-800 pt-4">
        <button
          onClick={toggleSidebar}
          className="w-full flex items-center justify-center gap-2 py-2 px-2.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-gray-900 transition-colors"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span className="text-xs">Collapse</span>
            </>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
