'use client';

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { OHLCV } from '@fin/shared';
import { cn } from '@/lib/utils/cn';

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
  volumeUp: 'rgba(0, 212, 170, 0.3)',
  volumeDown: 'rgba(255, 68, 68, 0.3)',
};

type SeriesApi = {
  setData: (d: unknown[]) => void;
  applyOptions: (opts: unknown) => void;
};

type ChartApi = {
  remove: () => void;
  applyOptions: (opts: unknown) => void;
  addCandlestickSeries: (opts?: unknown) => SeriesApi;
  addLineSeries: (opts?: unknown) => SeriesApi;
  addAreaSeries: (opts?: unknown) => SeriesApi;
  addHistogramSeries: (opts?: unknown) => SeriesApi;
  priceScale: (id: string) => { applyOptions: (opts: unknown) => void };
  timeScale: () => { fitContent: () => void; applyOptions: (opts: unknown) => void };
  subscribeCrosshairMove: (handler: (param: {
    seriesData: Map<SeriesApi, { close?: number; value?: number }>;
  }) => void) => void;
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

function computeBB(data: OHLCV[], period = 20, multiplier = 2) {
  const upper: { time: number; value: number }[] = [];
  const middle: { time: number; value: number }[] = [];
  const lower: { time: number; value: number }[] = [];
  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const avg = slice.reduce((s, c) => s + c.close, 0) / period;
    const std = Math.sqrt(slice.reduce((s, c) => s + (c.close - avg) ** 2, 0) / period);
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
  const chartRef = useRef<ChartApi | null>(null);
  const candleSeriesRef = useRef<SeriesApi | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const [chartType, setChartType] = useState<'candles' | 'line' | 'area'>('candles');
  const [activeIndicators, setActiveIndicators] = useState<IndicatorSet>(
    indicators ?? { volume: true }
  );
  const [isChartReady, setIsChartReady] = useState(false);

  const initChart = useCallback(async () => {
    if (!containerRef.current || !data.length) return;

    // Cleanup existing
    cleanupRef.current?.();
    cleanupRef.current = null;

    const { createChart } = await import('lightweight-charts');

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: height - 60,
      layout: {
        background: { color: CHART_COLORS.background } as { color: string },
        textColor: CHART_COLORS.text,
        fontFamily: 'Inter, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: CHART_COLORS.grid },
        horzLines: { color: CHART_COLORS.grid },
      },
      crosshair: {
        vertLine: { color: '#374151', style: 1 } as { color: string; style: number },
        horzLine: { color: '#374151', style: 1 } as { color: string; style: number },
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
    }) as unknown as ChartApi;

    chartRef.current = chart;

    // Main series
    let mainSeries: SeriesApi;

    if (chartType === 'candles') {
      mainSeries = chart.addCandlestickSeries({
        upColor: CHART_COLORS.upColor,
        downColor: CHART_COLORS.downColor,
        borderUpColor: CHART_COLORS.upColor,
        borderDownColor: CHART_COLORS.downColor,
        wickUpColor: CHART_COLORS.upColor,
        wickDownColor: CHART_COLORS.downColor,
      });
      mainSeries.setData(
        data.map((d) => ({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close }))
      );
    } else if (chartType === 'line') {
      mainSeries = chart.addLineSeries({ color: CHART_COLORS.upColor, lineWidth: 2 });
      mainSeries.setData(data.map((d) => ({ time: d.time, value: d.close })));
    } else {
      mainSeries = chart.addAreaSeries({
        topColor: 'rgba(0, 212, 170, 0.2)',
        bottomColor: 'rgba(0, 212, 170, 0)',
        lineColor: CHART_COLORS.upColor,
        lineWidth: 2,
      });
      mainSeries.setData(data.map((d) => ({ time: d.time, value: d.close })));
    }

    candleSeriesRef.current = mainSeries;

    // Volume histogram
    if (activeIndicators.volume) {
      const volSeries = chart.addHistogramSeries({
        color: CHART_COLORS.volumeUp,
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      chart.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volSeries.setData(
        data.map((d) => ({
          time: d.time,
          value: d.volume,
          color: d.close >= d.open ? CHART_COLORS.volumeUp : CHART_COLORS.volumeDown,
        }))
      );
    }

    // EMA 20
    if (activeIndicators.ema20 && data.length >= 20) {
      const s = chart.addLineSeries({ color: '#F59E0B', lineWidth: 1 } as { color: string; lineWidth: number });
      s.setData(computeEMA(data, 20));
    }

    // EMA 50
    if (activeIndicators.ema50 && data.length >= 50) {
      const s = chart.addLineSeries({ color: '#8B5CF6', lineWidth: 1 } as { color: string; lineWidth: number });
      s.setData(computeEMA(data, 50));
    }

    // EMA 200
    if (activeIndicators.ema200 && data.length >= 200) {
      const s = chart.addLineSeries({ color: '#EF4444', lineWidth: 1 } as { color: string; lineWidth: number });
      s.setData(computeEMA(data, 200));
    }

    // Bollinger Bands
    if (activeIndicators.bb && data.length >= 20) {
      const bb = computeBB(data);
      const upper = chart.addLineSeries({ color: 'rgba(99,102,241,0.6)', lineWidth: 1, lineStyle: 1 } as { color: string; lineWidth: number; lineStyle: number });
      const middle = chart.addLineSeries({ color: 'rgba(99,102,241,0.4)', lineWidth: 1, lineStyle: 2 } as { color: string; lineWidth: number; lineStyle: number });
      const lower = chart.addLineSeries({ color: 'rgba(99,102,241,0.6)', lineWidth: 1, lineStyle: 1 } as { color: string; lineWidth: number; lineStyle: number });
      upper.setData(bb.upper);
      middle.setData(bb.middle);
      lower.setData(bb.lower);
    }

    // Crosshair subscription
    if (onCrosshairMove) {
      (chart as unknown as { subscribeCrosshairMove: (h: (p: unknown) => void) => void }).subscribeCrosshairMove(
        (param: unknown) => {
          const p = param as { seriesData: Map<SeriesApi, { close?: number; value?: number }> };
          if (mainSeries && p.seriesData?.size > 0) {
            const point = p.seriesData.get(mainSeries);
            if (point) {
              onCrosshairMove(point.close ?? point.value ?? null);
              return;
            }
          }
          onCrosshairMove(null);
        }
      );
    }

    chart.timeScale().fitContent();
    setIsChartReady(true);

    // ResizeObserver
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        (chart as unknown as { applyOptions: (o: unknown) => void }).applyOptions({
          width: entry.contentRect.width,
        });
      }
    });
    ro.observe(containerRef.current);

    cleanupRef.current = () => {
      ro.disconnect();
      (chart as unknown as { remove: () => void }).remove();
      chartRef.current = null;
    };
  }, [data, chartType, activeIndicators, height, onCrosshairMove]);

  useEffect(() => {
    initChart();
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [initChart]);

  const toggleIndicator = (key: keyof IndicatorSet) => {
    setActiveIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <div
        className={cn('bg-gray-950 rounded-xl border border-gray-800 animate-pulse', className)}
        style={{ height }}
      >
        <div className="flex items-center justify-center h-full">
          <div className="text-gray-600 text-sm">Loading chart...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col bg-gray-950 rounded-xl overflow-hidden', className)}>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-800 gap-4 flex-wrap shrink-0">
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

        <div className="flex items-center gap-3 flex-wrap">
          {/* Chart type */}
          <div className="flex items-center gap-0.5 bg-gray-900 rounded-lg p-0.5">
            {(['candles', 'line', 'area'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setChartType(type)}
                className={cn(
                  'px-2 py-1 text-xs font-medium rounded capitalize transition-colors',
                  chartType === type ? 'bg-gray-700 text-gray-100' : 'text-gray-500 hover:text-gray-300'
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

      {/* Chart container */}
      <div
        ref={containerRef}
        className="w-full"
        style={{ height: height - 60 }}
      />
    </div>
  );
}
