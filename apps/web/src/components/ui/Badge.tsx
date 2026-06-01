import React from 'react';
import { cn } from '@/lib/utils/cn';

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'buy' | 'sell';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
  size?: 'sm' | 'md';
}

const variantClasses: Record<BadgeVariant, string> = {
  success: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  danger: 'bg-red-500/10 text-red-400 border border-red-500/20',
  warning: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
  info: 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  neutral: 'bg-gray-700 text-gray-300 border border-gray-600',
  buy: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
  sell: 'bg-red-500/15 text-red-400 border border-red-500/30',
};

const sizeClasses = {
  sm: 'px-1.5 py-0.5 text-xs',
  md: 'px-2 py-1 text-xs',
};

export function Badge({ variant = 'neutral', children, className, size = 'sm' }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
    >
      {children}
    </span>
  );
}

export function OrderStatusBadge({ status }: { status: string }) {
  const map: Record<string, BadgeVariant> = {
    FILLED: 'success',
    PARTIALLY_FILLED: 'warning',
    PENDING: 'info',
    OPEN: 'info',
    CANCELLED: 'neutral',
    REJECTED: 'danger',
    EXPIRED: 'neutral',
  };
  return <Badge variant={map[status] ?? 'neutral'}>{status}</Badge>;
}
