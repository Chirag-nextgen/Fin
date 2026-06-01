'use client';

import React from 'react';
import { cn } from '@/lib/utils/cn';
import { Quote } from '@fin/shared';

interface OrderBookProps {
  quote?: Quote;
  className?: string;
}

export function OrderBook({ quote, className }: OrderBookProps) {
  if (!quote) {
    return (
      <div className={cn('bg-gray-900 border border-gray-800 rounded-xl p-4', className)}>
        <p className="text-xs text-gray-500 text-center">No data</p>
      </div>
    );
  }

  const bid = parseFloat(quote.bid);
  const ask = parseFloat(quote.ask);
  const spread = ask - bid;
  const spreadPct = bid > 0 ? (spread / bid) * 100 : 0;

  // Simulated depth levels
  const levels = 5;
  const bidLevels = Array.from({ length: levels }, (_, i) => ({
    price: bid - i * spread * 0.5,
    size: Math.floor(Math.random() * 1000 + 100) * (levels - i),
  }));
  const askLevels = Array.from({ length: levels }, (_, i) => ({
    price: ask + i * spread * 0.5,
    size: Math.floor(Math.random() * 1000 + 100) * (levels - i),
  })).reverse();

  const maxSize = Math.max(...bidLevels.map((l) => l.size), ...askLevels.map((l) => l.size));

  return (
    <div className={cn('bg-gray-900 border border-gray-800 rounded-xl overflow-hidden', className)}>
      <div className="px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Order Book</h3>
      </div>

      <div className="p-3 space-y-0.5">
        {/* Asks */}
        {askLevels.map((level, i) => (
          <div key={i} className="relative flex items-center justify-between py-0.5">
            <div
              className="absolute right-0 h-full bg-red-500/10 rounded"
              style={{ width: `${(level.size / maxSize) * 100}%` }}
            />
            <span className="relative text-xs text-red-400 tabular-nums">
              {level.price.toFixed(2)}
            </span>
            <span className="relative text-xs text-gray-500 tabular-nums">
              {level.size.toLocaleString()}
            </span>
          </div>
        ))}

        {/* Spread */}
        <div className="flex items-center justify-between py-1.5 border-y border-gray-800 my-1">
          <span className="text-xs text-gray-500">Spread</span>
          <span className="text-xs text-gray-400 tabular-nums">
            {spread.toFixed(4)} ({spreadPct.toFixed(3)}%)
          </span>
        </div>

        {/* Bids */}
        {bidLevels.map((level, i) => (
          <div key={i} className="relative flex items-center justify-between py-0.5">
            <div
              className="absolute right-0 h-full bg-emerald-500/10 rounded"
              style={{ width: `${(level.size / maxSize) * 100}%` }}
            />
            <span className="relative text-xs text-emerald-400 tabular-nums">
              {level.price.toFixed(2)}
            </span>
            <span className="relative text-xs text-gray-500 tabular-nums">
              {level.size.toLocaleString()}
            </span>
          </div>
        ))}
      </div>

      {/* Buy/Sell pressure bar */}
      <div className="px-3 pb-3">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-emerald-400">
            {((bid / (bid + ask)) * 100).toFixed(0)}% Buy
          </span>
          <span className="text-red-400">
            {((ask / (bid + ask)) * 100).toFixed(0)}% Sell
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-red-500/30 overflow-hidden">
          <div
            className="h-full bg-emerald-500/70 rounded-full transition-all"
            style={{ width: `${(bid / (bid + ask)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
