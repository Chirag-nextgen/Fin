'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Filter, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getOrders, cancelOrder } from '@/lib/api/orders';
import { Badge, OrderStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils/cn';
import { formatDateTime } from '@/lib/utils/format';
import type { Order } from '@fin/shared';

const STATUS_FILTERS = ['ALL', 'OPEN', 'FILLED', 'PARTIALLY_FILLED', 'CANCELLED', 'REJECTED'] as const;
type StatusFilter = typeof STATUS_FILTERS[number];

export default function OrdersPage() {
  const { activeAccountId, accounts } = useAccountStore();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sideFilter, setSideFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const [page, setPage] = useState(1);

  const account = accounts.find((a) => a.id === activeAccountId);
  const currency = account?.currency === 'INR' ? '₹' : '$';

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['orders', activeAccountId, statusFilter, sideFilter, page],
    queryFn: () =>
      getOrders(
        activeAccountId ?? undefined,
        statusFilter !== 'ALL' ? statusFilter : undefined,
        page,
        25
      ),
    enabled: !!activeAccountId,
    refetchInterval: 10_000,
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => cancelOrder(orderId),
    onSuccess: () => {
      toast.success('Order cancelled');
      qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to cancel order');
    },
  });

  const ordersRaw = data as { data?: Order[]; total?: number } | Order[] | null;
  const orders = (Array.isArray(ordersRaw) ? ordersRaw : ordersRaw?.data ?? []) as Order[];
  const total = Array.isArray(ordersRaw) ? orders.length : (ordersRaw?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / 25));

  const filteredOrders = sideFilter !== 'ALL'
    ? orders.filter((o) => o.side === sideFilter)
    : orders;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Orders</h1>
          <p className="text-gray-400 text-sm mt-0.5">{total} total orders</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => refetch()}
        >
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1">
          <Filter className="h-4 w-4 text-gray-500" />
          <span className="text-xs text-gray-500">Status:</span>
        </div>
        <div className="flex gap-1 flex-wrap">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setPage(1); }}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-lg transition-colors',
                statusFilter === s
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-gray-900 border border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-700'
              )}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 ml-4">
          <span className="text-xs text-gray-500">Side:</span>
          {(['ALL', 'BUY', 'SELL'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSideFilter(s)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-lg transition-colors',
                sideFilter === s
                  ? s === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : s === 'SELL' ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-gray-900 border border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-700'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card padding="none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {[
                  { label: 'Symbol', align: 'left' },
                  { label: 'Side', align: 'left' },
                  { label: 'Type', align: 'left' },
                  { label: 'Status', align: 'left' },
                  { label: 'Qty', align: 'right' },
                  { label: 'Limit', align: 'right' },
                  { label: 'Fill Price', align: 'right' },
                  { label: 'Total', align: 'right' },
                  { label: 'Submitted', align: 'right' },
                  { label: '', align: 'right' },
                ].map(({ label, align }) => (
                  <th
                    key={label}
                    className={cn(
                      'px-4 py-3 text-xs text-gray-500 font-medium uppercase tracking-wider',
                      align === 'right' ? 'text-right' : 'text-left'
                    )}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 10 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <Skeleton className="h-4" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-16 text-gray-500 text-sm">
                    No orders found.{' '}
                    <Link href="/markets" className="text-emerald-400 hover:text-emerald-300">
                      Start trading →
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const qty = parseFloat(order.qty);
                  const fillPrice = order.avgFillPrice ? parseFloat(order.avgFillPrice) : null;
                  const filledQty = parseFloat(order.filledQty);
                  const total = fillPrice && filledQty ? fillPrice * filledQty : null;
                  const canCancel = ['OPEN', 'PENDING', 'PARTIALLY_FILLED'].includes(order.status);

                  return (
                    <tr
                      key={order.id}
                      className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/trade/${order.symbol}`}
                          className="font-semibold text-gray-100 hover:text-emerald-400 transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {order.symbol}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={order.side === 'BUY' ? 'buy' : 'sell'}>
                          {order.side}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-gray-300 text-xs">
                        {order.type}
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-gray-200 tabular-nums">
                        {qty.toFixed(qty < 1 ? 6 : 4)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-400 tabular-nums">
                        {order.limitPrice ? `${currency}${parseFloat(order.limitPrice).toFixed(2)}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-100 tabular-nums">
                        {fillPrice ? `${currency}${fillPrice.toFixed(2)}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-100 tabular-nums">
                        {total ? `${currency}${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-500 text-xs whitespace-nowrap">
                        {formatDateTime(order.submittedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canCancel && (
                          <Button
                            variant="danger"
                            size="xs"
                            loading={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate(order.id)}
                          >
                            Cancel
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-800">
            <span className="text-xs text-gray-500">{total} total orders</span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="xs"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </Button>
              <span className="text-xs text-gray-400">
                {page} / {totalPages}
              </span>
              <Button
                variant="ghost"
                size="xs"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
