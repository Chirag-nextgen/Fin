'use client';

import { useState, use, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { Bot, TrendingUp, TrendingDown, Newspaper, BarChart2, Sparkles } from 'lucide-react';
import { getHistory, getQuote, getNews, getIndicators } from '@/lib/api/market';
import { OrderForm } from '@/components/trading/OrderForm';
import { OrderBook } from '@/components/trading/OrderBook';
import { PriceDisplay, ChangeBadge } from '@/components/trading/PriceDisplay';
import { useAIStore } from '@/lib/store/useAIStore';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { useWebSocket } from '@/lib/websocket/useWebSocket';
import { Skeleton } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils/cn';
import type { AssetClass } from '@fin/shared';
import type { Timeframe } from '@/components/charts/CandlestickChart';

const CandlestickChart = dynamic(
  () => import('@/components/charts/CandlestickChart').then((m) => m.CandlestickChart),
  { ssr: false, loading: () => <Skeleton className="h-[480px] w-full rounded-xl" /> }
);

function inferAssetClass(symbol: string): AssetClass {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('-USDT') || upper.endsWith('-USD') || upper.endsWith('-BTC')) return 'CRYPTO';
  if (['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'MATIC', 'AVAX'].some((c) => upper.startsWith(c))) return 'CRYPTO';
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) return 'INDIAN_STOCK';
  if (upper.endsWith('=X') || ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF'].includes(upper)) return 'FOREX';
  if (['GC', 'CL', 'SI', 'NG', 'ZC'].includes(upper)) return 'COMMODITY';
  return 'US_STOCK';
}

type TabId = 'overview' | 'technicals' | 'news';

export default function TradePage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: rawSymbol } = use(params);
  const symbol = decodeURIComponent(rawSymbol).toUpperCase();
  const assetClass = inferAssetClass(symbol);

  const [timeframe, setTimeframe] = useState<Timeframe>('1D');
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [crosshairPrice, setCrosshairPrice] = useState<number | null>(null);

  const { setSymbol: setAISymbol, open: openAI } = useAIStore();
  const { subscribeToQuotes, unsubscribeFromQuotes } = useWebSocket();
  const liveQuote = useMarketStore((s) => s.quotes.get(symbol));

  useEffect(() => {
    subscribeToQuotes([symbol]);
    return () => unsubscribeFromQuotes([symbol]);
  }, [symbol, subscribeToQuotes, unsubscribeFromQuotes]);

  const { data: quote, isLoading: quoteLoading } = useQuery({
    queryKey: ['quote', symbol],
    queryFn: () => getQuote(symbol),
    staleTime: 10_000,
    refetchInterval: 15_000,
  });

  const { data: history = [], isLoading: histLoading } = useQuery({
    queryKey: ['history', symbol, timeframe],
    queryFn: () => getHistory(symbol, timeframe),
    staleTime: 60_000,
  });

  const { data: indicators } = useQuery({
    queryKey: ['indicators', symbol, timeframe],
    queryFn: () => getIndicators(symbol, timeframe),
    enabled: activeTab === 'technicals',
    staleTime: 300_000,
  });

  const { data: news = [] } = useQuery({
    queryKey: ['news', symbol],
    queryFn: () => getNews(symbol),
    enabled: activeTab === 'news',
    staleTime: 300_000,
  });

  const displayQuote = liveQuote ?? quote;
  const price = parseFloat(displayQuote?.last ?? '0');
  const change = parseFloat(displayQuote?.change ?? '0');
  const changePct = parseFloat(displayQuote?.changePercent ?? '0');
  const isPositive = change >= 0;

  const handleAIAnalyze = () => {
    setAISymbol(symbol);
    openAI();
  };

  const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart2 },
    { id: 'technicals', label: 'Technicals', icon: TrendingUp },
    { id: 'news', label: 'News', icon: Newspaper },
  ];

  const assetBadgeVariant = assetClass === 'CRYPTO' ? 'info' : assetClass === 'INDIAN_STOCK' ? 'warning' : 'neutral';

  return (
    <div className="space-y-4 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-bold text-gray-100">{symbol}</h1>
            <Badge variant={assetBadgeVariant} size="md">
              {assetClass.replace('_', ' ')}
            </Badge>
          </div>
          <div className="flex items-center gap-4 mt-2">
            {quoteLoading ? (
              <Skeleton className="h-9 w-52" />
            ) : (
              <>
                <PriceDisplay
                  price={crosshairPrice ?? price}
                  size="xl"
                  className="text-gray-100"
                />
                <ChangeBadge change={change} changePct={changePct} />
              </>
            )}
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<Sparkles className="h-4 w-4 text-indigo-400" />}
          onClick={handleAIAnalyze}
          className="border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10"
        >
          Analyze with AI
        </Button>
      </div>

      {/* Main trading grid */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* Chart — takes 3 cols */}
        <div className="xl:col-span-3">
          <CandlestickChart
            symbol={symbol}
            data={history}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            height={500}
            loading={histLoading}
            onCrosshairMove={setCrosshairPrice}
            className="rounded-xl border border-gray-800"
          />
        </div>

        {/* Right panel — order form + order book */}
        <div className="space-y-4">
          <OrderForm
            symbol={symbol}
            assetClass={assetClass}
            currentPrice={price}
          />
          <OrderBook quote={displayQuote} />
        </div>
      </div>

      {/* Bottom info tabs */}
      <Card padding="none">
        <div className="flex border-b border-gray-800 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={cn(
                'flex items-center gap-2 px-5 py-3.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors',
                activeTab === id
                  ? 'border-emerald-400 text-emerald-400'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
          <button
            onClick={handleAIAnalyze}
            className="flex items-center gap-2 px-5 py-3.5 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-indigo-400 hover:text-indigo-300 ml-auto"
          >
            <Bot className="h-4 w-4" />
            AI Analysis
          </button>
        </div>

        <div className="p-5">
          {/* Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {quoteLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
                </div>
              ) : displayQuote ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Open', value: `$${parseFloat(displayQuote.open).toFixed(2)}` },
                    { label: 'High', value: `$${parseFloat(displayQuote.high).toFixed(2)}`, color: 'text-emerald-400' },
                    { label: 'Low', value: `$${parseFloat(displayQuote.low).toFixed(2)}`, color: 'text-red-400' },
                    { label: 'Close', value: `$${parseFloat(displayQuote.close).toFixed(2)}` },
                    { label: 'Bid', value: `$${parseFloat(displayQuote.bid).toFixed(2)}` },
                    { label: 'Ask', value: `$${parseFloat(displayQuote.ask).toFixed(2)}` },
                    { label: 'Volume', value: parseFloat(displayQuote.volume) >= 1e6 ? `${(parseFloat(displayQuote.volume) / 1e6).toFixed(2)}M` : parseFloat(displayQuote.volume).toLocaleString() },
                    { label: 'Exchange', value: displayQuote.exchange },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-gray-800/50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 mb-1">{label}</p>
                      <p className={cn('text-sm font-semibold tabular-nums', color ?? 'text-gray-100')}>{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-sm text-center py-6">No quote data available</p>
              )}
            </div>
          )}

          {/* Technicals */}
          {activeTab === 'technicals' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* RSI */}
              <div className="bg-gray-800/50 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-gray-200 mb-3">Momentum</h3>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-xs text-gray-500">RSI (14)</span>
                      <span className={cn('text-xs font-medium tabular-nums',
                        indicators?.rsi && indicators.rsi > 70 ? 'text-red-400' :
                        indicators?.rsi && indicators.rsi < 30 ? 'text-emerald-400' : 'text-gray-200'
                      )}>
                        {indicators?.rsi?.toFixed(1) ?? '—'}
                      </span>
                    </div>
                    {indicators?.rsi && (
                      <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className={cn('h-full rounded-full', indicators.rsi > 70 ? 'bg-red-500' : indicators.rsi < 30 ? 'bg-emerald-500' : 'bg-yellow-500')}
                          style={{ width: `${Math.min(indicators.rsi, 100)}%` }}
                        />
                      </div>
                    )}
                    <div className="flex justify-between mt-0.5 text-[10px] text-gray-600">
                      <span>Oversold (30)</span>
                      <span>Overbought (70)</span>
                    </div>
                  </div>
                  {indicators?.macd && (
                    <div className="space-y-2">
                      {[
                        { label: 'MACD', value: indicators.macd.macd, colored: true },
                        { label: 'Signal', value: indicators.macd.signal, colored: false },
                        { label: 'Histogram', value: indicators.macd.histogram, colored: true },
                      ].map(({ label, value, colored }) => (
                        <div key={label} className="flex justify-between text-sm">
                          <span className="text-gray-500">{label}</span>
                          <span className={cn('tabular-nums font-medium', colored ? (value > 0 ? 'text-emerald-400' : 'text-red-400') : 'text-gray-200')}>
                            {value.toFixed(4)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Moving Averages */}
              <div className="bg-gray-800/50 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-gray-200 mb-3">Moving Averages</h3>
                <div className="space-y-2">
                  {[
                    { label: 'EMA 20', value: indicators?.ema20, color: '#F59E0B' },
                    { label: 'EMA 50', value: indicators?.ema50, color: '#8B5CF6' },
                    { label: 'EMA 200', value: indicators?.ema200, color: '#EF4444' },
                    { label: 'SMA 20', value: indicators?.sma20, color: '#3B82F6' },
                    { label: 'SMA 50', value: indicators?.sma50, color: '#EC4899' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                        <span className="text-gray-500">{label}</span>
                      </div>
                      <div className="text-right">
                        <span className={cn('text-sm font-medium tabular-nums',
                          value ? (price > value ? 'text-emerald-400' : 'text-red-400') : 'text-gray-500'
                        )}>
                          {value ? `$${value.toFixed(2)}` : '—'}
                        </span>
                        {value && (
                          <span className="text-xs ml-1 text-gray-500">
                            ({price > value ? 'Above' : 'Below'})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bollinger Bands */}
              <div className="bg-gray-800/50 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-gray-200 mb-3">Bollinger Bands</h3>
                {indicators?.bollingerBands ? (
                  <div className="space-y-2">
                    {[
                      { label: 'Upper', value: indicators.bollingerBands.upper, color: 'text-emerald-400' },
                      { label: 'Middle', value: indicators.bollingerBands.middle, color: 'text-indigo-400' },
                      { label: 'Lower', value: indicators.bollingerBands.lower, color: 'text-red-400' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="flex justify-between text-sm">
                        <span className="text-gray-500">{label} Band</span>
                        <span className={cn('tabular-nums font-medium', color)}>${value.toFixed(2)}</span>
                      </div>
                    ))}
                    {indicators.atr && (
                      <div className="flex justify-between text-sm border-t border-gray-700 pt-2 mt-2">
                        <span className="text-gray-500">ATR (14)</span>
                        <span className="text-gray-200 tabular-nums">{indicators.atr.toFixed(4)}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No data available</p>
                )}
              </div>
            </div>
          )}

          {/* News */}
          {activeTab === 'news' && (
            <div className="space-y-3">
              {news.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-8">
                  No recent news available for {symbol}
                </p>
              ) : (
                news.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-3 p-4 rounded-xl bg-gray-800/50 hover:bg-gray-800 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-100 group-hover:text-white line-clamp-2 leading-snug">
                        {item.headline}
                      </p>
                      {item.summary && (
                        <p className="text-xs text-gray-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {item.summary}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-gray-600">{item.source}</span>
                        <span className="text-xs text-gray-700">·</span>
                        <span className="text-xs text-gray-600">
                          {new Date(item.publishedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <Badge
                      variant={
                        item.sentiment === 'POSITIVE'
                          ? 'success'
                          : item.sentiment === 'NEGATIVE'
                          ? 'danger'
                          : 'neutral'
                      }
                      className="shrink-0 mt-0.5"
                    >
                      {item.sentiment}
                    </Badge>
                  </a>
                ))
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
