'use client';

import React from 'react';
import { ResponsiveContainer, AreaChart, Area, LineChart, Line } from 'recharts';
import { cn } from '@/lib/utils/cn';

interface SparklineData {
  value: number;
  time?: number;
}

interface MiniSparklineProps {
  data: SparklineData[] | number[];
  positive?: boolean;
  width?: number;
  height?: number;
  variant?: 'area' | 'line';
  className?: string;
}

export function MiniSparkline({
  data,
  positive,
  width = 80,
  height = 32,
  variant = 'area',
  className,
}: MiniSparklineProps) {
  const normalized = data.map((d) =>
    typeof d === 'number' ? { value: d } : d
  );

  if (!normalized.length) return null;

  // Auto-determine positive if not provided
  const isPositive =
    positive !== undefined
      ? positive
      : normalized[normalized.length - 1].value >= normalized[0].value;

  const color = isPositive ? '#00D4AA' : '#FF4444';

  if (variant === 'line') {
    return (
      <div className={cn('inline-block', className)} style={{ width, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={normalized}>
            <Line
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className={cn('inline-block', className)} style={{ width, height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={normalized}>
          <defs>
            <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.25} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#spark-${color.replace('#', '')})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
