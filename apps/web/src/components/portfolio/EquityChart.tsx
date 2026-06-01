'use client';

import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { PortfolioSnapshot } from '@fin/shared';
import { formatCurrency, formatDate, formatPercent } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { TabList } from '@/components/ui/Tabs';
import { Skeleton } from '@/components/ui/Skeleton';

type Period = '1W' | '1M' | '3M' | '1Y' | 'ALL';

interface EquityChartProps {
  data?: PortfolioSnapshot[];
  isLoading?: boolean;
  period?: Period;
  onPeriodChange?: (p: Period) => void;
  height?: number;
  currency?: string;
}

const PERIODS: Period[] = ['1W', '1M', '3M', '1Y', 'ALL'];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className="text-sm font-semibold text-gray-100">
        {formatCurrency(payload[0].value)}
      </p>
    </div>
  );
}

export function EquityChart({
  data = [],
  isLoading = false,
  period = '1M',
  onPeriodChange,
  height = 200,
  currency = 'USD',
}: EquityChartProps) {
  const chartData = data.map((d) => ({
    date: formatDate(d.date, 'MMM d'),
    value: parseFloat(d.totalValue),
    return: parseFloat(d.cumulativeReturn),
  }));

  const isPositive = chartData.length < 2 ||
    chartData[chartData.length - 1]?.value >= chartData[0]?.value;

  const color = isPositive ? '#00D4AA' : '#FF4444';
  const gradientId = `equity-gradient-${isPositive ? 'green' : 'red'}`;

  if (isLoading) {
    return <Skeleton style={{ height: height + 40 }} className="rounded-xl" />;
  }

  return (
    <div className="w-full">
      {/* Period selector */}
      {onPeriodChange && (
        <div className="flex gap-1 mb-3">
          {PERIODS.map((p) => (
            <button
              key={p}
              onClick={() => onPeriodChange(p)}
              className={cn(
                'px-2.5 py-1 text-xs font-medium rounded transition-colors',
                period === p
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
              )}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {chartData.length === 0 ? (
        <div
          className="flex items-center justify-center text-gray-500 text-sm"
          style={{ height }}
        >
          No data available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.15} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#111827" vertical={false} />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#6B7280', fontSize: 10 }}
              interval="preserveStartEnd"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#6B7280', fontSize: 10 }}
              tickFormatter={(v) => formatCurrency(v, currency, true)}
              width={60}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 4, fill: color, stroke: '#030712', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
