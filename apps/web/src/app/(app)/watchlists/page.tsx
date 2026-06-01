'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Plus, Trash2, Star, StarOff, X, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getWatchlists, createWatchlist, deleteWatchlist,
  addWatchlistItem, deleteWatchlistItem,
} from '@/lib/api/watchlists';
import { getQuote, searchAssets } from '@/lib/api/market';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { useWebSocket } from '@/lib/websocket/useWebSocket';
import { PriceDisplay, ChangeBadge } from '@/components/trading/PriceDisplay';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils/cn';
import type { AssetClass } from '@fin/shared';

function inferAssetClass(symbol: string): AssetClass {
  const u = symbol.toUpperCase();
  if (u.endsWith('-USDT') || u.endsWith('-USD') || ['BTC', 'ETH', 'BNB', 'SOL', 'XRP'].some(c => u.startsWith(c))) return 'CRYPTO';
  if (u.endsWith('.NS') || u.endsWith('.BO')) return 'INDIAN_STOCK';
  return 'US_STOCK';
}

function LiveQuoteCell({ symbol, assetClass }: { symbol: string; assetClass: string }) {
  const quotes = useMarketStore((s) => s.quotes);
  const liveQuote = quotes.get(symbol);

  const { data: quote } = useQuery({
    queryKey: ['quote', symbol],
    queryFn: () => getQuote(symbol, assetClass),
    staleTime: 10_000,
    refetchInterval: 15_000,
    enabled: !liveQuote,
  });

  const q = liveQuote ?? quote as { last?: string; change?: string; changePercent?: string } | undefined;
  const price = q ? parseFloat(q.last ?? '0') : null;
  const change = q ? parseFloat(q.change ?? '0') : null;
  const changePct = q ? parseFloat(q.changePercent ?? '0') : null;

  if (price === null) return <Skeleton className="h-10 w-20 ml-auto" />;

  return (
    <div className="text-right">
      <PriceDisplay price={price} size="sm" className="text-gray-100 block" />
      {change !== null && changePct !== null && (
        <span className={cn('text-xs font-medium tabular-nums', change >= 0 ? 'text-emerald-400' : 'text-red-400')}>
          {change >= 0 ? '+' : ''}{change.toFixed(2)} ({Math.abs(changePct).toFixed(2)}%)
        </span>
      )}
    </div>
  );
}

export default function WatchlistsPage() {
  const qc = useQueryClient();
  const { subscribeToQuotes, unsubscribeFromQuotes } = useWebSocket();

  const [activeWatchlistId, setActiveWatchlistId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [showAddSymbol, setShowAddSymbol] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [quickAddSymbol, setQuickAddSymbol] = useState('');

  const { data: watchlists = [], isLoading } = useQuery({
    queryKey: ['watchlists'],
    queryFn: getWatchlists,
    staleTime: 60_000,
  });

  const wlArr = watchlists as { id: string; name: string; items: { id: string; symbol: string; assetClass: string }[] }[];
  const current = wlArr.find((w) => w.id === activeWatchlistId) ?? wlArr[0] ?? null;

  // Subscribe to current watchlist symbols
  useEffect(() => {
    const symbols = current?.items.map((i) => i.symbol) ?? [];
    if (symbols.length > 0) {
      subscribeToQuotes(symbols);
      return () => unsubscribeFromQuotes(symbols);
    }
  }, [current?.id, current?.items.length, subscribeToQuotes, unsubscribeFromQuotes]);

  const { data: searchResults } = useQuery({
    queryKey: ['search', symbolQuery],
    queryFn: () => searchAssets(symbolQuery),
    enabled: symbolQuery.length >= 2,
    staleTime: 10_000,
  });

  const createMutation = useMutation({
    mutationFn: (name: string) => createWatchlist(name),
    onSuccess: (wl: { id: string; name: string }) => {
      toast.success(`Watchlist "${wl.name}" created`);
      qc.invalidateQueries({ queryKey: ['watchlists'] });
      setActiveWatchlistId(wl.id);
      setShowCreate(false);
      setNewName('');
    },
    onError: () => toast.error('Failed to create watchlist'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteWatchlist(id),
    onSuccess: () => {
      toast.success('Watchlist deleted');
      qc.invalidateQueries({ queryKey: ['watchlists'] });
      setActiveWatchlistId(null);
    },
    onError: () => toast.error('Failed to delete watchlist'),
  });

  const addItemMutation = useMutation({
    mutationFn: ({ symbol, assetClass }: { symbol: string; assetClass: AssetClass }) =>
      addWatchlistItem(current!.id, symbol, assetClass),
    onSuccess: () => {
      toast.success('Symbol added');
      qc.invalidateQueries({ queryKey: ['watchlists'] });
      setShowAddSymbol(false);
      setSymbolQuery('');
      setQuickAddSymbol('');
    },
    onError: () => toast.error('Failed to add symbol'),
  });

  const removeItemMutation = useMutation({
    mutationFn: ({ watchlistId, itemId }: { watchlistId: string; itemId: string }) =>
      deleteWatchlistItem(watchlistId, itemId),
    onSuccess: () => {
      toast.success('Symbol removed');
      qc.invalidateQueries({ queryKey: ['watchlists'] });
    },
    onError: () => toast.error('Failed to remove symbol'),
  });

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddSymbol.trim() || !current) return;
    const sym = quickAddSymbol.trim().toUpperCase();
    addItemMutation.mutate({ symbol: sym, assetClass: inferAssetClass(sym) });
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Watchlists</h1>
          <p className="text-gray-400 text-sm mt-0.5">{wlArr.length} watchlist{wlArr.length !== 1 ? 's' : ''}</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setShowCreate(true)}
        >
          New Watchlist
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Sidebar */}
        <div className="lg:col-span-1">
          <Card padding="sm">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-2 px-1">Your Lists</p>
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
              </div>
            ) : wlArr.length === 0 ? (
              <div className="text-center py-6">
                <Star className="h-6 w-6 text-gray-700 mx-auto mb-2" />
                <p className="text-xs text-gray-500">No watchlists</p>
                <button
                  onClick={() => setShowCreate(true)}
                  className="text-emerald-400 text-xs mt-1 hover:text-emerald-300"
                >
                  Create one →
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {wlArr.map((wl) => (
                  <button
                    key={wl.id}
                    onClick={() => setActiveWatchlistId(wl.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors',
                      current?.id === wl.id
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Star className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-medium truncate">{wl.name}</span>
                    </div>
                    <span className="text-xs text-gray-600 shrink-0">{wl.items.length}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Main content */}
        <div className="lg:col-span-3">
          {!current && !isLoading ? (
            <Card className="text-center py-16">
              <StarOff className="h-12 w-12 text-gray-700 mx-auto mb-4" />
              <p className="text-gray-400 font-medium">No watchlist selected</p>
              <Button
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={() => setShowCreate(true)}
              >
                Create Watchlist
              </Button>
            </Card>
          ) : current ? (
            <Card
              header={
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-emerald-400" />
                    <CardTitle>{current.name}</CardTitle>
                    <Badge variant="neutral" size="sm">{current.items.length}</Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="xs"
                      icon={<Search className="h-3.5 w-3.5" />}
                      onClick={() => setShowAddSymbol(true)}
                    >
                      Search & Add
                    </Button>
                    <Button
                      variant="danger"
                      size="xs"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      loading={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(current.id)}
                    />
                  </div>
                </div>
              }
              padding="none"
            >
              {/* Quick add form */}
              <form onSubmit={handleQuickAdd} className="flex gap-2 px-4 py-3 border-b border-gray-800">
                <input
                  value={quickAddSymbol}
                  onChange={(e) => setQuickAddSymbol(e.target.value)}
                  placeholder="Type symbol (AAPL, BTC-USDT...)  and press Enter"
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                />
                <Button type="submit" size="sm" disabled={!quickAddSymbol.trim()} loading={addItemMutation.isPending}>
                  Add
                </Button>
              </form>

              {current.items.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-gray-500 text-sm">No symbols in this watchlist</p>
                  <p className="text-gray-600 text-xs mt-1">Type a symbol above to add</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-800/50">
                  {current.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center px-4 py-3.5 hover:bg-gray-800/30 transition-colors group"
                    >
                      <Link
                        href={`/trade/${item.symbol}`}
                        className="flex items-center gap-3 flex-1 min-w-0"
                      >
                        <div className="w-9 h-9 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-emerald-400">
                            {item.symbol.slice(0, 2)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-100 hover:text-emerald-400 transition-colors">
                            {item.symbol}
                          </p>
                          <p className="text-xs text-gray-500">{item.assetClass.replace('_', ' ')}</p>
                        </div>
                      </Link>
                      <LiveQuoteCell symbol={item.symbol} assetClass={item.assetClass} />
                      <button
                        onClick={() => removeItemMutation.mutate({ watchlistId: current.id, itemId: item.id })}
                        className="ml-4 p-1.5 text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all rounded"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <Card className="py-12">
              <Skeleton className="h-full" />
            </Card>
          )}
        </div>
      </div>

      {/* Create Modal */}
      <Modal
        open={showCreate}
        onClose={() => { setShowCreate(false); setNewName(''); }}
        title="New Watchlist"
        size="sm"
      >
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-300 block mb-1.5">Name</label>
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && newName.trim() && createMutation.mutate(newName.trim())}
              placeholder="e.g. Tech Stocks, Crypto Picks"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <Button
            fullWidth
            onClick={() => newName.trim() && createMutation.mutate(newName.trim())}
            loading={createMutation.isPending}
            disabled={!newName.trim()}
          >
            Create Watchlist
          </Button>
        </div>
      </Modal>

      {/* Search & Add Modal */}
      <Modal
        open={showAddSymbol}
        onClose={() => { setShowAddSymbol(false); setSymbolQuery(''); }}
        title="Search & Add Symbol"
        description="Search for a symbol to add to your watchlist"
        size="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <input
              autoFocus
              value={symbolQuery}
              onChange={(e) => setSymbolQuery(e.target.value)}
              placeholder="Search symbol or company name..."
              className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-700/50 -mx-5 px-5">
            {symbolQuery.length < 2 ? (
              <p className="text-xs text-gray-500 text-center py-4">Type at least 2 characters</p>
            ) : !searchResults?.length ? (
              <p className="text-xs text-gray-500 text-center py-4">No results</p>
            ) : (
              searchResults.map((asset) => {
                const already = current?.items.some((i) => i.symbol === asset.symbol);
                return (
                  <button
                    key={asset.symbol}
                    disabled={already}
                    onClick={() =>
                      !already &&
                      addItemMutation.mutate({
                        symbol: asset.symbol,
                        assetClass: asset.assetClass as AssetClass,
                      })
                    }
                    className={cn(
                      'w-full flex items-center justify-between py-3 text-left transition-colors',
                      already ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800/50'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center">
                        <span className="text-xs font-bold text-gray-400">{asset.symbol.slice(0, 2)}</span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-100">{asset.symbol}</p>
                        <p className="text-xs text-gray-500">{asset.assetClass}</p>
                      </div>
                    </div>
                    {already ? (
                      <Badge variant="success" size="sm">Added</Badge>
                    ) : (
                      <span className="text-xs text-emerald-400">+ Add</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
