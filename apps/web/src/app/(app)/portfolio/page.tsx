'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  TrendingUp, TrendingDown, BarChart2, Award, Activity, AlertTriangle,
} from 'lucide-react';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { getPositions, getStats, getPerformance, getAllocation } from '@/lib/api/portfolio';
import { EquityChart } from '@/components/portfolio/EquityChart';
import { Card, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import type { Position } from '@fin/shared';

const PIE_COLORS = ['#00D4AA', '#6366F1', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6'];

type PerfPeriod = '1W' | '1M' | '3M' | '1Y' | 'ALL';

export default function PortfolioPage() {
  const router = useRouter();
  const { activeAccountId, accounts } = useAccountStore();
  const quotes = useMarketStore((s) => s.quotes);
  const [perfPeriod, setPerfPeriod] = useState<PerfPeriod>('1M');

  const account = accounts.find((a) => a.id === activeAccountId);
  const currency = account?.currency === 'INR' ? '₹' : '$';

  const { data: positions = [], isLoading: posLoading } = useQuery({
    queryKey: ['positions', activeAccountId],
    queryFn: () => getPositions(activeAccountId!),
    enabled: !!activeAccountId,
    refetchInterval: 30_000,
  });

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['portfolio-stats', activeAccountId],
    queryFn: () => getStats(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });

  const { data: perfData = [], isLoading: perfLoading } = useQuery({
    queryKey: ['performance', activeAccountId, perfPeriod],
    queryFn: () => getPerformance(activeAccountId!, perfPeriod),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });

  const { data: allocation } = useQuery({
    queryKey: ['allocation', activeAccountId],
    queryFn: () => getAllocation(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });

  const pos = (positions as Position[]);
  const statsData = stats as Record<string, string | number>;
  const allocData = allocation as { assetClass?: string; percent?: string; value?: string }[] | null;

  // Compute live values from market store
  const enrichedPositions = pos.map((p) => {
    const liveQuote = quotes.get(p.symbol);
    const currentPrice = liveQuote ? parseFloat(liveQuote.last) : parseFloat(p.currentPrice);
    const qty = parseFloat(p.qty);
    const marketValue = currentPrice * qty;
    const costBasis = parseFloat(p.costBasis);
    const unrealizedPnl = marketValue - costBasis;
    const unrealizedPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
    return { ...p, currentPrice, marketValue, unrealizedPnl, unrealizedPct };
  });

  const totalMarketValue = enrichedPositions.reduce((s, p) => s + p.marketValue, 0);
  const totalPnl = enrichedPositions.reduce((s, p) => s + p.unrealizedPnl, 0);

  // Allocation pie data
  const pieData = allocData?.map((a, i) => ({
    name: a.assetClass ?? `Item ${i}`,
    value: parseFloat(a.value ?? '0'),
    pct: parseFloat(a.percent ?? '0'),
  })) ?? enrichedPositions.map((p) => ({
    name: p.symbol,
    value: p.marketValue,
    pct: totalMarketValue > 0 ? (p.marketValue / totalMarketValue) * 100 : 0,
  })).slice(0, 8);

  const statCards = [
    {
      label: 'Total Return',
      value: statsData?.totalReturn
        ? `${parseFloat(String(statsData.totalReturn)) >= 0 ? '+' : ''}${currency}${Math.abs(parseFloat(String(statsData.totalReturn))).toFixed(2)}`
        : `${totalPnl >= 0 ? '+' : ''}${currency}${Math.abs(totalPnl).toFixed(2)}`,
      subvalue: statsData?.totalReturnPercent ? `${parseFloat(String(statsData.totalReturnPercent)) >= 0 ? '+' : ''}${statsData.totalReturnPercent}%` : undefined,
      positive: totalPnl >= 0,
      icon: TrendingUp,
    },
    {
      label: 'Win Rate',
      value: statsData?.winRate ? `${statsData.winRate}%` : '—',
      subvalue: statsData?.totalTrades ? `${statsData.profitableTrades}/${statsData.totalTrades} trades` : undefined,
      positive: true,
      icon: Award,
    },
    {
      label: 'Sharpe Ratio',
      value: statsData?.sharpeRatio ? Number(statsData.sharpeRatio).toFixed(2) : '—',
      positive: Number(statsData?.sharpeRatio ?? 0) >= 1,
      icon: BarChart2,
    },
    {
      label: 'Max Drawdown',
      value: statsData?.maxDrawdown ? `-${statsData.maxDrawdown}%` : '—',
      positive: false,
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Portfolio</h1>
        <p className="text-gray-400 text-sm mt-0.5">
          {pos.length} open position{pos.length !== 1 ? 's' : ''} ·{' '}
          {currency}{totalMarketValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} invested
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, subvalue, positive, icon: Icon }) => (
          <Card key={label}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-gray-500 uppercase tracking-wider">{label}</span>
              <Icon className="h-4 w-4 text-gray-600" />
            </div>
            {statsLoading ? (
              <Skeleton className="h-6 w-24" />
            ) : (
              <>
                <p className={cn('text-xl font-bold tabular-nums', positive ? 'text-emerald-400' : 'text-red-400')}>
                  {value}
                </p>
                {subvalue && <p className="text-xs text-gray-500 mt-0.5">{subvalue}</p>}
              </>
            )}
          </Card>
        ))}
      </div>

      {/* Equity Chart + Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card
          className="lg:col-span-2"
          header={<CardTitle>Equity Curve</CardTitle>}
          padding="md"
        >
          <EquityChart
            data={perfData}
            isLoading={perfLoading}
            period={perfPeriod}
            onPeriodChange={setPerfPeriod}
            height={220}
          />
        </Card>

        <Card header={<CardTitle>Allocation</CardTitle>} padding="md">
          {pieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1F2937', border: '1px solid #374151', borderRadius: 8 }}
                    formatter={(v: number) => [`${currency}${v.toFixed(2)}`, 'Value']}
                    labelStyle={{ color: '#9CA3AF' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {pieData.slice(0, 5).map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="text-xs text-gray-400">{item.name}</span>
                    </div>
                    <span className="text-xs text-gray-300 tabular-nums">{item.pct.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-40 text-gray-500 text-sm">
              No positions to display
            </div>
          )}
        </Card>
      </div>

      {/* Positions Table */}
      <Card
        header={
          <div className="flex items-center justify-between w-full">
            <CardTitle>Positions ({pos.length})</CardTitle>
            <span className={cn('text-sm font-semibold tabular-nums', totalPnl >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {totalPnl >= 0 ? '+' : ''}{currency}{Math.abs(totalPnl).toFixed(2)} unrealized P&L
            </span>
          </div>
        }
        padding="none"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['Symbol', 'Qty', 'Avg Cost', 'Current', 'Market Value', 'Unrealized P&L', 'Day P&L', 'Allocation'].map((h, i) => (
                  <th
                    key={h}
                    className={cn(
                      'px-4 py-3 text-xs text-gray-500 font-medium uppercase tracking-wider',
                      i === 0 ? 'text-left' : 'text-right',
                      i >= 5 && 'hidden lg:table-cell',
                      i === 7 && 'hidden xl:table-cell'
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>
                    ))}
                  </tr>
                ))
              ) : enrichedPositions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-gray-500 text-sm">
                    No open positions.{' '}
                    <Link href="/markets" className="text-emerald-400 hover:text-emerald-300">
                      Start trading →
                    </Link>
                  </td>
                </tr>
              ) : (
                enrichedPositions.map((p) => {
                  const allocation = totalMarketValue > 0
                    ? ((p.marketValue / totalMarketValue) * 100).toFixed(1)
                    : '0';
                  const dayPnl = parseFloat(p.dayPnl);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => router.push(`/trade/${p.symbol}`)}
                      className="border-b border-gray-800/50 hover:bg-gray-800/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center">
                            <span className="text-xs font-bold text-emerald-400">{p.symbol.slice(0, 2)}</span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-100">{p.symbol}</p>
                            <p className="text-xs text-gray-500">{p.assetClass.replace('_', ' ')}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-gray-200 tabular-nums">
                        {parseFloat(p.qty).toFixed(parseFloat(p.qty) < 1 ? 6 : 4)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-300 tabular-nums">
                        {currency}{parseFloat(p.avgEntryPrice).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-100 tabular-nums">
                        {currency}{p.currentPrice.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-100 tabular-nums">
                        {currency}{p.marketValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right hidden lg:table-cell">
                        <p className={cn('tabular-nums font-semibold text-sm', p.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                          {p.unrealizedPnl >= 0 ? '+' : ''}{currency}{Math.abs(p.unrealizedPnl).toFixed(2)}
                        </p>
                        <p className={cn('text-xs tabular-nums', p.unrealizedPnl >= 0 ? 'text-emerald-500' : 'text-red-500')}>
                          {p.unrealizedPnl >= 0 ? '+' : ''}{p.unrealizedPct.toFixed(2)}%
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right hidden lg:table-cell">
                        <span className={cn('text-sm tabular-nums', dayPnl >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                          {dayPnl >= 0 ? '+' : ''}{currency}{Math.abs(dayPnl).toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right hidden xl:table-cell">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-16 bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.min(parseFloat(allocation), 100)}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-400 tabular-nums w-10 text-right">
                            {allocation}%
                          </span>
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
