'use client';

import React from 'react';
import Link from 'next/link';
import { Position } from '@fin/shared';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { formatCurrency, formatPercent, getPnlColor } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface PositionCardProps {
  position: Position;
  compact?: boolean;
}

export function PositionCard({ position, compact = false }: PositionCardProps) {
  const quotes = useMarketStore((s) => s.quotes);
  const liveQuote = quotes.get(position.symbol);

  const currentPrice = liveQuote
    ? parseFloat(liveQuote.last)
    : parseFloat(position.currentPrice);
  const qty = parseFloat(position.qty);
  const marketValue = currentPrice * qty;
  const costBasis = parseFloat(position.costBasis);
  const unrealizedPnl = marketValue - costBasis;
  const unrealizedPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;

  const pnlColor = getPnlColor(unrealizedPnl);

  const symbol = position.currency === 'INR' ? '₹' : '$';

  if (compact) {
    return (
      <Link
        href={`/trade/${position.symbol}`}
        className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-gray-800/50 transition-colors group"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center">
            <span className="text-xs font-bold text-emerald-400">
              {position.symbol.slice(0, 2)}
            </span>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-100">{position.symbol}</p>
            <p className="text-xs text-gray-500">{qty} shares</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold text-gray-100 tabular-nums">
            {symbol}{marketValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className={cn('text-xs tabular-nums', pnlColor)}>
            {unrealizedPnl >= 0 ? '+' : ''}{symbol}{Math.abs(unrealizedPnl).toFixed(2)} ({formatPercent(unrealizedPct, true)})
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/trade/${position.symbol}`}
      className="block bg-gray-900 border border-gray-800 rounded-xl p-4 hover:border-gray-700 transition-colors"
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-100">{position.symbol}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{qty} shares · {position.assetClass}</p>
        </div>
        <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full',
          position.side === 'LONG' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
        )}>
          {position.side}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-gray-500">Mkt Value</p>
          <p className="text-sm font-semibold text-gray-100 tabular-nums">
            {symbol}{marketValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">P&L</p>
          <p className={cn('text-sm font-semibold tabular-nums', pnlColor)}>
            {unrealizedPnl >= 0 ? '+' : ''}{symbol}{Math.abs(unrealizedPnl).toFixed(2)}
          </p>
          <p className={cn('text-xs tabular-nums', pnlColor)}>
            {formatPercent(unrealizedPct, true)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Avg Entry</p>
          <p className="text-sm text-gray-300 tabular-nums">
            {symbol}{parseFloat(position.avgEntryPrice).toFixed(2)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Current</p>
          <p className="text-sm text-gray-300 tabular-nums">
            {symbol}{currentPrice.toFixed(2)}
          </p>
        </div>
      </div>
    </Link>
  );
}
