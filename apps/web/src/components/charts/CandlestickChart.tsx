'use client';

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { OHLCV } from '@fin/shared';
import { cn } from '@/lib/utils/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import { TabList } from '@/components/ui/Tabs';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D' | '1W';

export interface IndicatorSet {
  ema20?: boolean;
  ema50?: boolean;
  ema200?: boolean;
  bb?: boolean;
  volume?: boolean;
}

interface CandlestickChartProps {
  symbol: string;
  data: OHLCV[];
  timeframe: Timeframe;
  indicators?: IndicatorSet;
  onTimeframeChange?: (tf: Timeframe) => void;
  height?: number;
  loading?: boolean;
  className?: string;
  onCrosshairMove?: (price: number | null) => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D', '1W'];

const CHART_COLORS = {
  background: '#030712',
  text: '#9CA3AF',
  grid: '#111827',
  border: '#1F2937',
  upColor: '#00D4AA',
  downColor: '#FF4444',
  wickUpColor: '#00D4AA',
  wickDownColor: '#FF4444',
  volumeUp: 'rgba(0, 212, 170, 0.3)',
  volumeDown: 'rgba(255, 68, 68, 0.3)',
};

function computeEMA(data: OHLCV[], period: number): { time: number; value: number }[] {
  const result: { time: number; value: number }[] = [];
  const k = 2 / (period + 1);
  let ema = data[0]?.close ?? 0;

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      const slice = data.slice(0, i + 1);
      ema = slice.reduce((s, c) => s + c.close, 0) / slice.length;
    } else {
      ema = data[i].close * k + ema * (1 - k);
    }
    result.push({ time: data[i].time, value: ema });
  }
  return result;
}

function computeBB(
  data: OHLCV[],
  period: number = 20,
  multiplier: number = 2
): {
  upper: { time: number; value: number }[];
  middle: { time: number; value: number }[];
  lower: { time: number; value: number }[];
} {
  const upper: { time: number; value: number }[] = [];
  const middle: { time: number; value: number }[] = [];
  const lower: { time: number; value: number }[] = [];

  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const avg = slice.reduce((s, c) => s + c.close, 0) / period;
    const variance = slice.reduce((s, c) => s + (c.close - avg) ** 2, 0) / period;
    const std = Math.sqrt(variance);

    upper.push({ time: data[i].time, value: avg + multiplier * std });
    middle.push({ time: data[i].time, value: avg });
    lower.push({ time: data[i].time, value: avg - multiplier * std });
  }
  return { upper, middle, lower };
}

export function CandlestickChart({
  symbol,
  data,
  timeframe,
  indicators = { volume: true },
  onTimeframeChange,
  height = 500,
  loading = false,
  className,
  onCrosshairMove,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<unknown>(null);
  const candleSeriesRef = useRef<unknown>(null);
  const volumeSeriesRef = useRef<unknown>(null);
  const indicatorSeriesRef = useRef<Map<string, unknown>>(new Map());
  const [chartType, setChartType] = useState<'candles' | 'line' | 'area'>('candles');
  const [activeIndicators, setActiveIndicators] = useState<IndicatorSet>(
    indicators ?? { volume: true }
  );

  const initChart = useCallback(async () => {
    if (!containerRef.current || !data.length) return;

    const { createChart, CandlestickSeries, LineSeries, AreaSeries, HistogramSeries } = await import(
      'lightweight-charts'
    );

    // Cleanup old chart
    if (chartRef.current) {
      (chartRef.current as { remove: () => void }).remove();
      chartRef.current = null;
    }

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: height - 60,
      layout: {
        background: { color: CHART_COLORS.background },
        textColor: CHART_COLORS.text,
        fontFamily: 'Inter, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: CHART_COLORS.grid },
        horzLines: { color: CHART_COLORS.grid },
      },
      crosshair: {
        vertLine: { color: '#374151', width: 1, style: 1 },
        horzLine: { color: '#374151', width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: CHART_COLORS.border,
        scaleMargins: { top: 0.1, bottom: activeIndicators.volume ? 0.25 : 0.1 },
      },
      timeScale: {
        borderColor: CHART_COLORS.border,
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: true,
      handleScale: true,
    });

    chartRef.current = chart;

    // Main series
    let mainSeries: unknown;

    if (chartType === 'candles') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: CHART_COLORS.upColor,
        downColor: CHART_COLORS.downColor,
        borderUpColor: CHART_COLORS.upColor,
        borderDownColor: CHART_COLORS.downColor,
        wickUpColor: CHART_COLORS.wickUpColor,
        wickDownColor: CHART_COLORS.wickDownColor,
      });
      (mainSeries as { setData: (d: unknown[]) => void }).setData(
        data.map((d) => ({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close }))
      );
    } else if (chartType === 'line') {
      mainSeries = chart.addSeries(LineSeries, {
        color: CHART_COLORS.upColor,
        lineWidth: 2,
      });
      (mainSeries as { setData: (d: unknown[]) => void }).setData(
        data.map((d) => ({ time: d.time, value: d.close }))
      );
    } else {
      mainSeries = chart.addSeries(AreaSeries, {
        topColor: 'rgba(0, 212, 170, 0.2)',
        bottomColor: 'rgba(0, 212, 170, 0)',
        lineColor: CHART_COLORS.upColor,
        lineWidth: 2,
      });
      (mainSeries as { setData: (d: unknown[]) => void }).setData(
        data.map((d) => ({ time: d.time, value: d.close }))
      );
    }

    candleSeriesRef.current = mainSeries;

    // Volume
    if (activeIndicators.volume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        color: CHART_COLORS.volumeUp,
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      chart.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      (volSeries as { setData: (d: unknown[]) => void }).setData(
        data.map((d) => ({
          time: d.time,
          value: d.volume,
          color: d.close >= d.open ? CHART_COLORS.volumeUp : CHART_COLORS.volumeDown,
        }))
      );
      volumeSeriesRef.current = volSeries;
    }

    const newIndicatorSeries = new Map<string, unknown>();

    // EMA 20
    if (activeIndicators.ema20 && data.length >= 20) {
      const ema20 = computeEMA(data, 20);
      const s = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1 });
      (s as { setData: (d: unknown[]) => void }).setData(ema20);
      newIndicatorSeries.set('ema20', s);
    }

    // EMA 50
    if (activeIndicators.ema50 && data.length >= 50) {
      const ema50 = computeEMA(data, 50);
      const s = chart.addSeries(LineSeries, { color: '#8B5CF6', lineWidth: 1 });
      (s as { setData: (d: unknown[]) => void }).setData(ema50);
      newIndicatorSeries.set('ema50', s);
    }

    // EMA 200
    if (activeIndicators.ema200 && data.length >= 200) {
      const ema200 = computeEMA(data, 200);
      const s = chart.addSeries(LineSeries, { color: '#EF4444', lineWidth: 1 });
      (s as { setData: (d: unknown[]) => void }).setData(ema200);
      newIndicatorSeries.set('ema200', s);
    }

    // Bollinger Bands
    if (activeIndicators.bb && data.length >= 20) {
      const bb = computeBB(data);
      const upperS = chart.addSeries(LineSeries, {
        color: 'rgba(99, 102, 241, 0.6)',
        lineWidth: 1,
        lineStyle: 1,
      });
      const middleS = chart.addSeries(LineSeries, {
        color: 'rgba(99, 102, 241, 0.4)',
        lineWidth: 1,
        lineStyle: 2,
      });
      const lowerS = chart.addSeries(LineSeries, {
        color: 'rgba(99, 102, 241, 0.6)',
        lineWidth: 1,
        lineStyle: 1,
      });
      (upperS as { setData: (d: unknown[]) => void }).setData(bb.upper);
      (middleS as { setData: (d: unknown[]) => void }).setData(bb.middle);
      (lowerS as { setData: (d: unknown[]) => void }).setData(bb.lower);
      newIndicatorSeries.set('bb-upper', upperS);
      newIndicatorSeries.set('bb-middle', middleS);
      newIndicatorSeries.set('bb-lower', lowerS);
    }

    indicatorSeriesRef.current = newIndicatorSeries;

    // Crosshair
    if (onCrosshairMove) {
      chart.subscribeCrosshairMove((param) => {
        if (param.seriesData.size > 0 && candleSeriesRef.current) {
          const point = param.seriesData.get(candleSeriesRef.current as Parameters<typeof param.seriesData.get>[0]);
          if (point) {
            const p = point as { close?: number; value?: number };
            onCrosshairMove(p.close ?? p.value ?? null);
          }
        } else {
          onCrosshairMove(null);
        }
      });
    }

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(containerRef.current);

    chart.timeScale().fitContent();

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, chartType, activeIndicators, height, onCrosshairMove]);

  useEffect(() => {
    const cleanup = initChart();
    return () => {
      cleanup?.then((fn) => fn?.());
    };
  }, [initChart]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (chartRef.current) {
        (chartRef.current as { remove: () => void }).remove();
        chartRef.current = null;
      }
    };
  }, []);

  const toggleIndicator = (key: keyof IndicatorSet) => {
    setActiveIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return <Skeleton className={cn('rounded-xl', className)} style={{ height }} />;
  }

  return (
    <div className={cn('flex flex-col bg-gray-950 rounded-xl overflow-hidden', className)}>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-800 gap-4 flex-wrap">
        {/* Timeframes */}
        <div className="flex items-center gap-0.5">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => onTimeframeChange?.(tf)}
              className={cn(
                'px-2.5 py-1 text-xs font-medium rounded transition-colors',
                timeframe === tf
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
              )}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {/* Chart type */}
          <div className="flex items-center gap-0.5 bg-gray-900 rounded-lg p-0.5">
            {(['candles', 'line', 'area'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setChartType(type)}
                className={cn(
                  'px-2 py-1 text-xs font-medium rounded capitalize transition-colors',
                  chartType === type
                    ? 'bg-gray-700 text-gray-100'
                    : 'text-gray-500 hover:text-gray-300'
                )}
              >
                {type}
              </button>
            ))}
          </div>

          {/* Indicators */}
          <div className="flex items-center gap-1">
            {(['ema20', 'ema50', 'ema200', 'bb', 'volume'] as (keyof IndicatorSet)[]).map((ind) => (
              <button
                key={ind}
                onClick={() => toggleIndicator(ind)}
                className={cn(
                  'px-2 py-1 text-xs font-medium rounded transition-colors',
                  activeIndicators[ind]
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'text-gray-600 hover:text-gray-400 bg-gray-900'
                )}
              >
                {ind.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div ref={containerRef} className="flex-1 w-full" style={{ height: height - 60 }} />
    </div>
  );
}
