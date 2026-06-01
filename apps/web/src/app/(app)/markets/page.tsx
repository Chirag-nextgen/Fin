'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, TrendingUp, TrendingDown, X } from 'lucide-react';
import { getMovers, searchAssets } from '@/lib/api/market';
import { MiniSparkline } from '@/components/charts/MiniSparkline';
import { Card, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/Badge';
import { TabList } from '@/components/ui/Tabs';
import { cn } from '@/lib/utils/cn';
import type { MarketMover } from '@fin/shared';

type MarketTab = 'US' | 'CRYPTO' | 'INDIAN' | 'FOREX' | 'COMMODITIES';

const TAB_ASSET_CLASS: Record<MarketTab, string> = {
  US: 'US_STOCK',
  CRYPTO: 'CRYPTO',
  INDIAN: 'INDIAN_STOCK',
  FOREX: 'FOREX',
  COMMODITIES: 'COMMODITY',
};

const TABS: { value: MarketTab; label: string }[] = [
  { value: 'US', label: 'US Stocks' },
  { value: 'CRYPTO', label: 'Crypto' },
  { value: 'INDIAN', label: 'Indian' },
  { value: 'FOREX', label: 'Forex' },
  { value: 'COMMODITIES', label: 'Commodities' },
];

function MoverRow({ mover, type }: { mover: MarketMover; type: 'gainer' | 'loser' }) {
  const router = useRouter();
  const pct = parseFloat(mover.changePercent);
  const price = parseFloat(mover.price);
  const volume = parseFloat(mover.volume);

  return (
    <button
      onClick={() => router.push(`/trade/${mover.symbol}`)}
      className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-colors text-left"
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-gray-400">{mover.symbol.slice(0, 2)}</span>
        </div>
        <div>
          <p className="text-sm font-medium text-gray-100">{mover.symbol}</p>
          <p className="text-xs text-gray-500 truncate max-w-[120px]">{mover.name}</p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <MiniSparkline
          data={Array.from({ length: 10 }, (_, i) => ({
            value: price * (1 + (Math.random() - 0.5) * 0.08 + (type === 'gainer' ? i * 0.003 : -i * 0.003)),
          }))}
          positive={type === 'gainer'}
          width={56}
          height={24}
        />
        <div className="text-right min-w-[80px]">
          <p className="text-sm font-medium text-gray-100 tabular-nums">
            ${price < 1 ? price.toFixed(6) : price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className={cn('text-xs font-medium tabular-nums', type === 'gainer' ? 'text-emerald-400' : 'text-red-400')}>
            {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
          </p>
        </div>
        {volume > 0 && (
          <div className="text-right min-w-[56px] hidden md:block">
            <p className="text-xs text-gray-500 tabular-nums">Vol</p>
            <p className="text-xs text-gray-400 tabular-nums">
              {volume >= 1e6 ? `${(volume / 1e6).toFixed(1)}M` : `${(volume / 1e3).toFixed(0)}K`}
            </p>
          </div>
        )}
      </div>
    </button>
  );
}

export default function MarketsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<MarketTab>('US');
  const [searchQuery, setSearchQuery] = useState('');

  const assetClass = TAB_ASSET_CLASS[activeTab];

  const { data: gainers = [], isLoading: gainersLoading } = useQuery({
    queryKey: ['movers', assetClass, 'gainers'],
    queryFn: () => getMovers(assetClass, 'gainers', 8),
    staleTime: 60_000,
  });

  const { data: losers = [], isLoading: losersLoading } = useQuery({
    queryKey: ['movers', assetClass, 'losers'],
    queryFn: () => getMovers(assetClass, 'losers', 8),
    staleTime: 60_000,
  });

  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ['search', searchQuery],
    queryFn: () => searchAssets(searchQuery),
    enabled: searchQuery.length >= 2,
    staleTime: 10_000,
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Markets</h1>
        <p className="text-gray-400 text-sm mt-0.5">Real-time market data and movers</p>
      </div>

      {/* Search */}
      <div className="relative max-w-lg">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search symbol or company name..."
          className="w-full bg-gray-900 border border-gray-700 rounded-xl pl-10 pr-9 py-2.5 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition-colors"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {searchQuery.length >= 2 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-20 overflow-hidden">
            {searchLoading ? (
              <div className="px-4 py-3 text-sm text-gray-500">Searching...</div>
            ) : !searchResults?.length ? (
              <div className="px-4 py-3 text-sm text-gray-500">No results for "{searchQuery}"</div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-gray-700/50">
                {searchResults.map((asset) => (
                  <button
                    key={asset.symbol}
                    onClick={() => {
                      router.push(`/trade/${asset.symbol}`);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-700 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center">
                        <span className="text-xs font-bold text-gray-400">{asset.symbol.slice(0, 2)}</span>
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-medium text-gray-100">{asset.symbol}</p>
                        <p className="text-xs text-gray-500">{asset.assetClass}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-200 tabular-nums">
                        ${parseFloat(asset.last).toFixed(2)}
                      </p>
                      <p className={cn('text-xs tabular-nums', parseFloat(asset.changePercent) >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                        {parseFloat(asset.changePercent) >= 0 ? '+' : ''}{parseFloat(asset.changePercent).toFixed(2)}%
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <TabList
        tabs={TABS}
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as MarketTab)}
        variant="underline"
      />

      {/* Movers grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Gainers */}
        <Card
          header={
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <CardTitle>Top Gainers</CardTitle>
            </div>
          }
          padding="none"
        >
          {gainersLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : gainers.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-500">
              No data available
            </div>
          ) : (
            <div className="divide-y divide-gray-800/50">
              {gainers.map((m) => (
                <MoverRow key={m.symbol} mover={m} type="gainer" />
              ))}
            </div>
          )}
        </Card>

        {/* Losers */}
        <Card
          header={
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-red-400" />
              <CardTitle>Top Losers</CardTitle>
            </div>
          }
          padding="none"
        >
          {losersLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : losers.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-500">
              No data available
            </div>
          ) : (
            <div className="divide-y divide-gray-800/50">
              {losers.map((m) => (
                <MoverRow key={m.symbol} mover={m} type="loser" />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* All assets table */}
      <Card
        header={
          <div className="flex items-center justify-between w-full">
            <CardTitle>Market Overview — {activeTab}</CardTitle>
            <span className="text-xs text-gray-500">{gainers.length + losers.length} assets shown</span>
          </div>
        }
        padding="none"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['Symbol', 'Name', 'Price', 'Change', 'Volume'].map((h, i) => (
                  <th
                    key={h}
                    className={cn(
                      'px-4 py-3 text-xs text-gray-500 font-medium uppercase tracking-wider',
                      i === 0 ? 'text-left' : 'text-right',
                      i === 1 && 'hidden sm:table-cell text-left',
                      i === 4 && 'hidden md:table-cell'
                    )}
                  >
                    {h}
                  </th>
                ))}
                <th className="px-4 py-3 text-xs text-gray-500 font-medium uppercase tracking-wider text-right hidden lg:table-cell">
                  Chart
                </th>
              </tr>
            </thead>
            <tbody>
              {gainersLoading && losersLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {[1, 2, 3, 4, 5].map((j) => (
                      <td key={j} className="px-4 py-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : [...gainers, ...losers].length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-500 text-sm">
                    No market data available. Configure API keys in settings.
                  </td>
                </tr>
              ) : (
                [...gainers, ...losers].map((m) => {
                  const pct = parseFloat(m.changePercent);
                  const price = parseFloat(m.price);
                  const volume = parseFloat(m.volume);
                  const isPos = pct >= 0;

                  return (
                    <tr
                      key={m.symbol}
                      onClick={() => router.push(`/trade/${m.symbol}`)}
                      className="border-b border-gray-800/50 hover:bg-gray-800/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-gray-800 flex items-center justify-center">
                            <span className="text-xs font-bold text-gray-400">{m.symbol.slice(0, 2)}</span>
                          </div>
                          <span className="font-semibold text-gray-100">{m.symbol}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-400 hidden sm:table-cell text-xs truncate max-w-[160px]">
                        {m.name}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-100 tabular-nums">
                        ${price < 1 ? price.toFixed(6) : price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={cn(
                          'inline-flex items-center gap-0.5 text-xs font-medium px-2 py-0.5 rounded-full tabular-nums',
                          isPos ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                        )}>
                          {isPos ? '▲' : '▼'} {Math.abs(pct).toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-gray-400 text-xs tabular-nums hidden md:table-cell">
                        {volume > 0
                          ? volume >= 1e9
                            ? `${(volume / 1e9).toFixed(2)}B`
                            : volume >= 1e6
                            ? `${(volume / 1e6).toFixed(1)}M`
                            : `${(volume / 1e3).toFixed(0)}K`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <div className="flex justify-end">
                          <MiniSparkline
                            data={Array.from({ length: 12 }, (_, i) => ({
                              value: price * (1 + (Math.random() - 0.5) * 0.06),
                            }))}
                            positive={isPos}
                            width={64}
                            height={24}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
