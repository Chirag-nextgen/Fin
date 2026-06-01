'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  TrendingUp, TrendingDown, DollarSign, Activity,
  ArrowUpRight, Sparkles, RefreshCw,
} from 'lucide-react';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { useAIStore } from '@/lib/store/useAIStore';
import { getAccounts } from '@/lib/api/accounts';
import { getPositions, getPerformance } from '@/lib/api/portfolio';
import { getOrders } from '@/lib/api/orders';
import { getMovers } from '@/lib/api/market';
import { getWatchlists } from '@/lib/api/watchlists';
import { EquityChart } from '@/components/portfolio/EquityChart';
import { PositionCard } from '@/components/portfolio/PositionCard';
import { PriceDisplay, ChangeBadge } from '@/components/trading/PriceDisplay';
import { MiniSparkline } from '@/components/charts/MiniSparkline';
import { Badge, OrderStatusBadge } from '@/components/ui/Badge';
import { Card, CardTitle } from '@/components/ui/Card';
import { Skeleton, SkeletonCard } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { formatCurrency, formatDateTime, formatPercent } from '@/lib/utils/format';
import type { Position, Order } from '@fin/shared';

type Period = '1W' | '1M' | '3M' | '1Y' | 'ALL';

export default function DashboardPage() {
  const { activeAccountId } = useAccountStore();
  const { open: openAI, setSymbol: setAISymbol } = useAIStore();
  const [perfPeriod, setPerfPeriod] = useState<Period>('1M');

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: getAccounts,
    staleTime: 60_000,
  });
  const account = accounts.find((a) => a.id === activeAccountId) ?? accounts[0];

  const { data: positions = [], isLoading: posLoading } = useQuery({
    queryKey: ['positions', activeAccountId],
    queryFn: () => getPositions(activeAccountId!),
    enabled: !!activeAccountId,
    staleTime: 30_000,
  });

  const { data: perfData = [], isLoading: perfLoading } = useQuery({
    queryKey: ['performance', activeAccountId, perfPeriod],
    queryFn: () => getPerformance(activeAccountId!, perfPeriod),
    enabled: !!activeAccountId,
    staleTime: 60_000,
  });

  const { data: recentOrdersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['orders', activeAccountId, { page: 1, pageSize: 5 }],
    queryFn: () => getOrders({ accountId: activeAccountId!, page: 1, pageSize: 5 }),
    enabled: !!activeAccountId,
    staleTime: 15_000,
  });

  const { data: usGainers } = useQuery({
    queryKey: ['movers', 'US_STOCK', 'gainers'],
    queryFn: () => getMovers('US_STOCK', 'gainers', 5),
    staleTime: 120_000,
  });

  const { data: usLosers } = useQuery({
    queryKey: ['movers', 'US_STOCK', 'losers'],
    queryFn: () => getMovers('US_STOCK', 'losers', 5),
    staleTime: 120_000,
  });

  const { data: cryptoMovers } = useQuery({
    queryKey: ['movers', 'CRYPTO', 'gainers'],
    queryFn: () => getMovers('CRYPTO', 'gainers', 5),
    staleTime: 120_000,
  });

  const { data: watchlists = [] } = useQuery({
    queryKey: ['watchlists'],
    queryFn: getWatchlists,
    staleTime: 60_000,
  });

  const topPositions = (positions as Position[]).slice(0, 3);
  const totalInvested = (positions as Position[]).reduce(
    (sum, p) => sum + parseFloat(p.marketValue), 0
  );
  const totalUnrealized = (positions as Position[]).reduce(
    (sum, p) => sum + parseFloat(p.unrealizedPnl), 0
  );
  const cashBalance = parseFloat(account?.cashBalance ?? '0');
  const totalValue = cashBalance + totalInvested;
  const dayPnl = parseFloat(account?.dayPnl ?? '0');
  const dayPnlPct = parseFloat(account?.dayPnlPercent ?? '0');
  const totalReturn = parseFloat(account?.totalReturn ?? '0');

  const recentOrders = (recentOrdersData?.data ?? []) as Order[];

  const handleAIAnalyze = () => {
    setAISymbol(null);
    openAI();
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Dashboard</h1>
          <p className="text-gray-400 text-sm mt-0.5">Your portfolio overview</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => window.location.reload()}
        >
          Refresh
        </Button>
      </div>

      {/* Account Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="col-span-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 uppercase tracking-wider">Total Value</span>
            <DollarSign className="h-4 w-4 text-gray-600" />
          </div>
          {!account ? (
            <Skeleton className="h-7 w-32 mb-1" />
          ) : (
            <div className="text-2xl font-bold text-gray-100 tabular-nums">
              {formatCurrency(totalValue, account?.currency ?? 'USD')}
            </div>
          )}
          <div className={cn('text-xs mt-1 tabular-nums', dayPnl >= 0 ? 'text-emerald-400' : 'text-red-400')}>
            {dayPnl >= 0 ? '+' : ''}{formatCurrency(dayPnl)} today ({formatPercent(dayPnlPct, true)})
          </div>
        </Card>

        <Card className="col-span-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 uppercase tracking-wider">Cash</span>
            <Activity className="h-4 w-4 text-gray-600" />
          </div>
          {!account ? (
            <Skeleton className="h-7 w-28 mb-1" />
          ) : (
            <div className="text-2xl font-bold text-emerald-400 tabular-nums">
              {formatCurrency(cashBalance, account?.currency ?? 'USD')}
            </div>
          )}
          <div className="text-xs text-gray-500 mt-1">Buying power available</div>
        </Card>

        <Card className="col-span-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 uppercase tracking-wider">Invested</span>
            <TrendingUp className="h-4 w-4 text-gray-600" />
          </div>
          <div className="text-2xl font-bold text-gray-100 tabular-nums">
            {formatCurrency(totalInvested, account?.currency ?? 'USD')}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {positions.length} position{positions.length !== 1 ? 's' : ''}
          </div>
        </Card>

        <Card className="col-span-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 uppercase tracking-wider">Total Return</span>
            {totalReturn >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div className={cn('text-2xl font-bold tabular-nums', totalReturn >= 0 ? 'text-emerald-400' : 'text-red-400')}>
            {totalReturn >= 0 ? '+' : ''}{formatCurrency(totalReturn, account?.currency ?? 'USD')}
          </div>
          <div className={cn('text-xs mt-1 tabular-nums', totalReturn >= 0 ? 'text-emerald-400' : 'text-red-400')}>
            {formatPercent(parseFloat(account?.totalReturnPercent ?? '0'), true)} all time
          </div>
        </Card>
      </div>

      {/* Equity Chart + Top Positions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card
          className="lg:col-span-2"
          header={<CardTitle>Portfolio Performance</CardTitle>}
          padding="md"
        >
          <EquityChart
            data={perfData}
            isLoading={perfLoading}
            period={perfPeriod}
            onPeriodChange={setPerfPeriod}
            height={180}
          />
        </Card>

        <Card
          header={
            <div className="flex items-center justify-between w-full">
              <CardTitle>Top Positions</CardTitle>
              <Link href="/portfolio" className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
                View all <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          }
          padding="sm"
        >
          {posLoading ? (
            <div className="space-y-1 p-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
            </div>
          ) : topPositions.length === 0 ? (
            <div className="text-center py-8 px-4">
              <p className="text-gray-500 text-sm">No open positions</p>
              <Link
                href="/markets"
                className="text-emerald-400 text-xs mt-2 inline-block hover:text-emerald-300"
              >
                Explore markets →
              </Link>
            </div>
          ) : (
            <div>
              {topPositions.map((pos) => (
                <PositionCard key={pos.id} position={pos} compact />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Market Movers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* US Gainers */}
        <Card header={<CardTitle>US Gainers</CardTitle>} padding="sm">
          <div className="divide-y divide-gray-800/50">
            {(usGainers ?? []).map((m) => (
              <Link key={m.symbol} href={`/trade/${m.symbol}`} className="flex items-center justify-between px-3 py-2.5 hover:bg-gray-800/50 transition-colors">
                <div>
                  <p className="text-sm font-medium text-gray-100">{m.symbol}</p>
                  <p className="text-xs text-gray-500 truncate max-w-[120px]">{m.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-200 tabular-nums">${parseFloat(m.price).toFixed(2)}</p>
                  <p className="text-xs text-emerald-400 tabular-nums">+{parseFloat(m.changePercent).toFixed(2)}%</p>
                </div>
              </Link>
            ))}
            {!usGainers?.length && (
              <p className="text-xs text-gray-500 text-center py-4">No data available</p>
            )}
          </div>
        </Card>

        {/* US Losers */}
        <Card header={<CardTitle>US Losers</CardTitle>} padding="sm">
          <div className="divide-y divide-gray-800/50">
            {(usLosers ?? []).map((m) => (
              <Link key={m.symbol} href={`/trade/${m.symbol}`} className="flex items-center justify-between px-3 py-2.5 hover:bg-gray-800/50 transition-colors">
                <div>
                  <p className="text-sm font-medium text-gray-100">{m.symbol}</p>
                  <p className="text-xs text-gray-500 truncate max-w-[120px]">{m.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-200 tabular-nums">${parseFloat(m.price).toFixed(2)}</p>
                  <p className="text-xs text-red-400 tabular-nums">{parseFloat(m.changePercent).toFixed(2)}%</p>
                </div>
              </Link>
            ))}
            {!usLosers?.length && (
              <p className="text-xs text-gray-500 text-center py-4">No data available</p>
            )}
          </div>
        </Card>

        {/* Crypto */}
        <Card header={<CardTitle>Crypto Movers</CardTitle>} padding="sm">
          <div className="divide-y divide-gray-800/50">
            {(cryptoMovers ?? []).map((m) => (
              <Link key={m.symbol} href={`/trade/${m.symbol}`} className="flex items-center justify-between px-3 py-2.5 hover:bg-gray-800/50 transition-colors">
                <div>
                  <p className="text-sm font-medium text-gray-100">{m.symbol}</p>
                  <p className="text-xs text-gray-500">{m.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-200 tabular-nums">${parseFloat(m.price).toFixed(2)}</p>
                  <p className={cn('text-xs tabular-nums', parseFloat(m.changePercent) >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {parseFloat(m.changePercent) >= 0 ? '+' : ''}{parseFloat(m.changePercent).toFixed(2)}%
                  </p>
                </div>
              </Link>
            ))}
            {!cryptoMovers?.length && (
              <p className="text-xs text-gray-500 text-center py-4">No data available</p>
            )}
          </div>
        </Card>
      </div>

      {/* Recent Orders + Watchlist + AI */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Orders */}
        <Card
          className="lg:col-span-2"
          header={
            <div className="flex items-center justify-between w-full">
              <CardTitle>Recent Orders</CardTitle>
              <Link href="/orders" className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
                View all <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          }
          padding="none"
        >
          {ordersLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-gray-500 text-sm">No orders yet.</p>
              <Link href="/trade/AAPL" className="text-emerald-400 text-xs mt-1 inline-block hover:text-emerald-300">
                Start trading →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-800/50">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Badge variant={order.side === 'BUY' ? 'buy' : 'sell'}>
                      {order.side}
                    </Badge>
                    <div>
                      <p className="text-sm font-medium text-gray-100">{order.symbol}</p>
                      <p className="text-xs text-gray-500">{order.type} · {formatDateTime(order.submittedAt)}</p>
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <OrderStatusBadge status={order.status} />
                    <div>
                      <p className="text-sm text-gray-200 tabular-nums">{order.qty} shares</p>
                      <p className="text-xs text-gray-500 tabular-nums">
                        {order.avgFillPrice
                          ? `@ $${parseFloat(order.avgFillPrice).toFixed(2)}`
                          : 'Pending'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* AI Quick Prompt */}
        <Card className="bg-gradient-to-br from-gray-900 to-gray-900 border-gray-800">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold gradient-text">Fin AI Analyst</p>
              <p className="text-xs text-gray-500">Powered by Claude</p>
            </div>
          </div>
          <p className="text-sm text-gray-400 mb-4">
            Get AI-powered insights about your portfolio, market analysis, and trading opportunities.
          </p>
          <div className="space-y-2">
            {[
              'Analyze my portfolio',
              "What's moving today?",
              'Best opportunities now',
            ].map((prompt) => (
              <button
                key={prompt}
                onClick={() => {
                  setAISymbol(null);
                  openAI();
                }}
                className="w-full text-left px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-400 hover:text-gray-200 hover:border-gray-600 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
          <Button
            variant="primary"
            fullWidth
            size="sm"
            className="mt-3"
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={handleAIAnalyze}
          >
            Open AI Chat
          </Button>
        </Card>
      </div>
    </div>
  );
}
