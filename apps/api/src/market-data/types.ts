export interface Quote {
  symbol: string;
  price: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  change?: number;
  changePercent?: number;
  bid?: number;
  ask?: number;
  bidSize?: number;
  askSize?: number;
  timestamp?: number;
  currency?: string;
  exchange?: string;
  assetClass?: string;
}

export interface OHLCV {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange?: string;
  assetClass?: string;
  currency?: string;
  type?: string;
}

export interface MarketMover {
  symbol: string;
  name?: string;
  price?: number;
  change: number;
  changePercent: number;
  volume?: number;
  assetClass?: string;
}

export interface TechnicalIndicators {
  symbol: string;
  timeframe: string;
  rsi?: number;
  macd?: { macd: number; signal: number; histogram: number };
  ema20?: number;
  ema50?: number;
  ema200?: number;
  bbands?: { upper: number; middle: number; lower: number };
  atr?: number;
  timestamp?: number;
}

export interface NewsItem {
  id?: string;
  headline: string;
  summary?: string;
  url?: string;
  source?: string;
  publishedAt?: string | number;
  symbols?: string[];
  sentiment?: 'positive' | 'negative' | 'neutral';
}
