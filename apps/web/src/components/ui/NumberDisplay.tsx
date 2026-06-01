'use client';

import React from 'react';
import { cn } from '@/lib/utils/cn';
import { formatCurrency, formatPercent, getPnlColor } from '@/lib/utils/format';

interface NumberDisplayProps {
  value: number | string;
  currency?: string;
  showSign?: boolean;
  colored?: boolean;
  className?: string;
  prefix?: string;
}

export function NumberDisplay({
  value,
  currency = 'USD',
  showSign = false,
  colored = true,
  className,
  prefix,
}: NumberDisplayProps) {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  const colorClass = colored ? getPnlColor(num) : '';
  const sign = showSign && num > 0 ? '+' : '';

  return (
    <span className={cn('tabular-nums price-value', colored && colorClass, className)}>
      {prefix}
      {sign}
      {formatCurrency(value, currency)}
    </span>
  );
}

interface PctDisplayProps {
  value: number | string;
  showSign?: boolean;
  colored?: boolean;
  className?: string;
}

export function PctDisplay({
  value,
  showSign = true,
  colored = true,
  className,
}: PctDisplayProps) {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  const colorClass = colored ? getPnlColor(num) : '';

  return (
    <span className={cn('tabular-nums price-value', colored && colorClass, className)}>
      {formatPercent(value, showSign)}
    </span>
  );
}

interface PnlDisplayProps {
  value: number | string;
  percent?: number | string;
  currency?: string;
  className?: string;
  compact?: boolean;
}

export function PnlDisplay({
  value,
  percent,
  currency = 'USD',
  className,
  compact = false,
}: PnlDisplayProps) {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  const colorClass = getPnlColor(num);
  const sign = num > 0 ? '+' : '';

  const symbol = currency === 'INR' ? '₹' : '$';

  return (
    <span className={cn('tabular-nums price-value', colorClass, className)}>
      {sign}{symbol}{Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: compact ? 0 : 2, maximumFractionDigits: 2 })}
      {percent !== undefined && (
        <span className="ml-1 text-xs opacity-80">
          ({formatPercent(percent, true)})
        </span>
      )}
    </span>
  );
}
