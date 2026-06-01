'use client';

import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AssetClass, OrderSide, OrderType, TimeInForce } from '@fin/shared';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { useMarketStore } from '@/lib/store/useMarketStore';
import { createOrder } from '@/lib/api/orders';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils/cn';

interface OrderFormProps {
  symbol: string;
  assetClass: AssetClass;
  currentPrice?: number;
}

export function OrderForm({ symbol, assetClass, currentPrice: propPrice }: OrderFormProps) {
  const queryClient = useQueryClient();
  const { accounts, activeAccountId, setActiveAccount } = useAccountStore();
  const quotes = useMarketStore((s) => s.quotes);
  const liveQuote = quotes.get(symbol);
  const currentPrice = liveQuote ? parseFloat(liveQuote.last) : propPrice ?? 0;

  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [timeInForce, setTimeInForce] = useState<TimeInForce>('DAY');
  const [qty, setQty] = useState('');
  const [notional, setNotional] = useState('');
  const [limitPrice, setLimitPrice] = useState(currentPrice ? currentPrice.toFixed(2) : '');
  const [stopPrice, setStopPrice] = useState('');
  const [qtyMode, setQtyMode] = useState<'shares' | 'dollars'>('shares');
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const activeAccount = accounts.find((a) => a.id === activeAccountId);

  useEffect(() => {
    if (currentPrice && !limitPrice) {
      setLimitPrice(currentPrice.toFixed(2));
    }
  }, [currentPrice, limitPrice]);

  const estimatedQty = qtyMode === 'dollars' && notional && currentPrice
    ? parseFloat(notional) / currentPrice
    : parseFloat(qty) || 0;

  const estimatedValue = estimatedQty * currentPrice;

  const buyingPower = activeAccount
    ? parseFloat(activeAccount.cashBalance)
    : 0;

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (qtyMode === 'shares' && (!qty || parseFloat(qty) <= 0)) {
      errs.qty = 'Quantity must be greater than 0';
    }
    if (qtyMode === 'dollars' && (!notional || parseFloat(notional) <= 0)) {
      errs.notional = 'Amount must be greater than 0';
    }
    if (['LIMIT', 'STOP_LIMIT'].includes(orderType) && (!limitPrice || parseFloat(limitPrice) <= 0)) {
      errs.limitPrice = 'Limit price required';
    }
    if (['STOP', 'STOP_LIMIT'].includes(orderType) && (!stopPrice || parseFloat(stopPrice) <= 0)) {
      errs.stopPrice = 'Stop price required';
    }
    if (side === 'BUY' && estimatedValue > buyingPower && orderType === 'MARKET') {
      errs.buying_power = 'Insufficient buying power';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const mutation = useMutation({
    mutationFn: () =>
      createOrder({
        accountId: activeAccountId!,
        symbol,
        assetClass,
        side,
        type: orderType,
        timeInForce,
        qty: qtyMode === 'shares' ? qty : estimatedQty.toFixed(8),
        limitPrice: ['LIMIT', 'STOP_LIMIT'].includes(orderType) ? limitPrice : undefined,
        stopPrice: ['STOP', 'STOP_LIMIT'].includes(orderType) ? stopPrice : undefined,
        notional: qtyMode === 'dollars' ? notional : undefined,
      }),
    onSuccess: () => {
      toast.success(`${side} order placed for ${symbol}`);
      setShowConfirm(false);
      setQty('');
      setNotional('');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to place order');
      setShowConfirm(false);
    },
  });

  const handleSubmit = () => {
    if (!validate()) return;
    setShowConfirm(true);
  };

  const handleConfirm = () => {
    mutation.mutate();
  };

  const isBuy = side === 'BUY';
  const symbol$ = activeAccount?.currency === 'INR' ? '₹' : '$';

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      {/* Buy / Sell tabs */}
      <div className="grid grid-cols-2">
        <button
          onClick={() => setSide('BUY')}
          className={cn(
            'py-3 text-sm font-semibold transition-colors',
            isBuy
              ? 'bg-emerald-500/20 text-emerald-400 border-b-2 border-emerald-400'
              : 'text-gray-500 hover:text-gray-300 border-b border-gray-800'
          )}
        >
          Buy
        </button>
        <button
          onClick={() => setSide('SELL')}
          className={cn(
            'py-3 text-sm font-semibold transition-colors',
            !isBuy
              ? 'bg-red-500/20 text-red-400 border-b-2 border-red-400'
              : 'text-gray-500 hover:text-gray-300 border-b border-gray-800'
          )}
        >
          Sell
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* Account selector */}
        <Select
          label="Account"
          value={activeAccountId ?? ''}
          onValueChange={setActiveAccount}
          options={accounts.map((a) => ({
            value: a.id,
            label: `${a.name} · ${symbol$}${parseFloat(a.cashBalance).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
          }))}
        />

        {/* Order type */}
        <Select
          label="Order Type"
          value={orderType}
          onValueChange={(v) => setOrderType(v as OrderType)}
          options={[
            { value: 'MARKET', label: 'Market' },
            { value: 'LIMIT', label: 'Limit' },
            { value: 'STOP', label: 'Stop' },
            { value: 'STOP_LIMIT', label: 'Stop Limit' },
          ]}
        />

        {/* Quantity mode toggle + input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-sm font-medium text-gray-300">
              {qtyMode === 'shares' ? 'Quantity (Shares)' : 'Amount ($)'}
            </label>
            <button
              onClick={() => setQtyMode((m) => (m === 'shares' ? 'dollars' : 'shares'))}
              className="text-xs text-emerald-400 hover:text-emerald-300"
            >
              Switch to {qtyMode === 'shares' ? 'Dollars' : 'Shares'}
            </button>
          </div>
          {qtyMode === 'shares' ? (
            <Input
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="0"
              type="number"
              min="0"
              step="any"
              error={errors.qty}
            />
          ) : (
            <Input
              value={notional}
              onChange={(e) => setNotional(e.target.value)}
              placeholder="0.00"
              type="number"
              min="0"
              step="any"
              inputPrefix={<span className="text-sm">{symbol$}</span>}
              error={errors.notional}
            />
          )}
        </div>

        {/* Limit Price */}
        {['LIMIT', 'STOP_LIMIT'].includes(orderType) && (
          <Input
            label="Limit Price"
            value={limitPrice}
            onChange={(e) => setLimitPrice(e.target.value)}
            placeholder={currentPrice?.toFixed(2) ?? '0.00'}
            type="number"
            step="any"
            inputPrefix={<span className="text-sm">{symbol$}</span>}
            error={errors.limitPrice}
          />
        )}

        {/* Stop Price */}
        {['STOP', 'STOP_LIMIT'].includes(orderType) && (
          <Input
            label="Stop Price"
            value={stopPrice}
            onChange={(e) => setStopPrice(e.target.value)}
            placeholder="0.00"
            type="number"
            step="any"
            inputPrefix={<span className="text-sm">{symbol$}</span>}
            error={errors.stopPrice}
          />
        )}

        {/* TIF */}
        <Select
          label="Time in Force"
          value={timeInForce}
          onValueChange={(v) => setTimeInForce(v as TimeInForce)}
          options={[
            { value: 'DAY', label: 'Day Only' },
            { value: 'GTC', label: 'Good Till Cancelled' },
            { value: 'IOC', label: 'Immediate or Cancel' },
            { value: 'FOK', label: 'Fill or Kill' },
          ]}
        />

        {/* Summary */}
        <div className="bg-gray-800 rounded-lg p-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">Est. Quantity</span>
            <span className="text-gray-200 tabular-nums">
              {estimatedQty > 0 ? estimatedQty.toFixed(estimatedQty < 1 ? 6 : 4) : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Est. Value</span>
            <span className="text-gray-200 tabular-nums">
              {estimatedValue > 0 ? `${symbol$}${estimatedValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
            </span>
          </div>
          <div className="flex justify-between border-t border-gray-700 pt-2">
            <span className="text-gray-400">Buying Power</span>
            <span className={cn('tabular-nums', errors.buying_power ? 'text-red-400' : 'text-gray-200')}>
              {symbol$}{buyingPower.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {errors.buying_power && (
          <p className="text-xs text-red-400">{errors.buying_power}</p>
        )}

        {/* Submit */}
        <Button
          fullWidth
          variant="primary"
          size="lg"
          onClick={handleSubmit}
          disabled={!activeAccountId}
          className={cn(
            isBuy
              ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-500'
              : 'bg-red-500/80 hover:bg-red-500 border-red-500/80'
          )}
        >
          {isBuy ? 'Place Buy Order' : 'Place Sell Order'}
        </Button>
      </div>

      {/* Confirmation Modal */}
      <Modal
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        title="Confirm Order"
        description="Review your order before submitting"
      >
        <div className="space-y-3">
          <div className="bg-gray-800 rounded-lg p-4 space-y-2.5">
            {[
              ['Symbol', symbol],
              ['Side', side],
              ['Type', orderType],
              ['Quantity', `${estimatedQty.toFixed(estimatedQty < 1 ? 6 : 4)} shares`],
              ...(orderType !== 'MARKET' && limitPrice ? [['Limit Price', `${symbol$}${limitPrice}`]] : []),
              ...(stopPrice ? [['Stop Price', `${symbol$}${stopPrice}`]] : []),
              ['Est. Value', `${symbol$}${estimatedValue.toFixed(2)}`],
              ['Time in Force', timeInForce],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-gray-400">{label}</span>
                <span className={cn(
                  'font-medium',
                  label === 'Side' ? (isBuy ? 'text-emerald-400' : 'text-red-400') : 'text-gray-200'
                )}>
                  {value}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 text-center">
            This is a paper trade and will not affect real money.
          </p>
          <div className="flex gap-3">
            <Button
              variant="ghost"
              fullWidth
              onClick={() => setShowConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              fullWidth
              loading={mutation.isPending}
              onClick={handleConfirm}
              className={cn(
                isBuy
                  ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-500'
                  : 'bg-red-500/80 hover:bg-red-500 border-red-500/80'
              )}
            >
              Confirm {side}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
