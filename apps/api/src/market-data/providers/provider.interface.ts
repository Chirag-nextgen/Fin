export interface Quote {
  symbol: string;
  assetClass: string;
  exchange: string;
  bid: string;
  ask: string;
  last: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  change: string;
  changePercent: string;
  timestamp: number;
  currency: string;
  price?: number; // convenience numeric alias for last
}

export interface OHLCV {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SearchResult {
  symbol: string;
  name: string;
  assetClass: string;
  exchange: string;
  currency: string;
}

export interface MarketMover {
  symbol: string;
  name: string;
  assetClass: string;
  price: string;
  change: string;
  changePercent: string;
  volume: string;
}

export interface TechnicalIndicators {
  symbol: string;
  timeframe: string;
  rsi: number | null;
  macd: { macd: number; signal: number; histogram: number } | null;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  sma20: number | null;
  bollingerBands: { upper: number; middle: number; lower: number } | null;
  atr: number | null;
  volume24h: string | null;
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

export interface IMarketDataProvider {
  getQuote(symbol: string): Promise<Quote>;
  getQuotes?(symbols: string[]): Promise<Quote[]>;
  getHistory(symbol: string, timeframe: string, from?: string, to?: string): Promise<OHLCV[]>;
  search?(query: string): Promise<SearchResult[]>;
  getMovers?(): Promise<MarketMover[]>;
}
