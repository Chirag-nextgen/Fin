'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils/cn';
import { formatPrice } from '@/lib/utils/format';

interface PriceDisplayProps {
  price: number | string;
  decimals?: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showArrow?: boolean;
  colored?: boolean;
}

const sizeClasses = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-xl font-semibold',
  xl: 'text-3xl font-bold',
};

export function PriceDisplay({
  price,
  decimals,
  className,
  size = 'md',
  showArrow = false,
  colored = false,
}: PriceDisplayProps) {
  const num = typeof price === 'string' ? parseFloat(price) : price;
  const prevRef = useRef<number>(num);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (isNaN(num)) return;
    const prev = prevRef.current;

    if (!isNaN(prev) && num !== prev) {
      setFlash(num > prev ? 'up' : 'down');
      const t = setTimeout(() => setFlash(null), 600);
      prevRef.current = num;
      return () => clearTimeout(t);
    }
    prevRef.current = num;
  }, [num]);

  const colorClass = colored
    ? flash === 'up' || (flash === null && num > prevRef.current)
      ? 'text-emerald-400'
      : flash === 'down'
      ? 'text-red-400'
      : 'text-gray-100'
    : '';

  return (
    <span
      className={cn(
        'tabular-nums price-value transition-colors duration-200',
        sizeClasses[size],
        flash === 'up' && 'flash-green',
        flash === 'down' && 'flash-red',
        colorClass,
        className
      )}
    >
      {showArrow && !isNaN(num) && prevRef.current !== num && (
        <span className="mr-1 text-xs">
          {num > prevRef.current ? '▲' : '▼'}
        </span>
      )}
      {isNaN(num) ? '—' : formatPrice(num, decimals)}
    </span>
  );
}

interface ChangeBadgeProps {
  change: number | string;
  changePct: number | string;
  className?: string;
}

export function ChangeBadge({ change, changePct, className }: ChangeBadgeProps) {
  const num = typeof change === 'string' ? parseFloat(change) : change;
  const pct = typeof changePct === 'string' ? parseFloat(changePct) : changePct;

  const isPos = num >= 0;
  const sign = isPos ? '+' : '';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full tabular-nums',
        isPos
          ? 'bg-emerald-500/10 text-emerald-400'
          : 'bg-red-500/10 text-red-400',
        className
      )}
    >
      <span>{isPos ? '▲' : '▼'}</span>
      <span>{sign}{Math.abs(num).toFixed(2)}</span>
      <span>({sign}{Math.abs(pct).toFixed(2)}%)</span>
    </span>
  );
}
