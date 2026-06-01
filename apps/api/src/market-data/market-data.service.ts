import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlpacaProvider } from './providers/alpaca.provider';
import { BinanceProvider } from './providers/binance.provider';
import { UpstoxProvider } from './providers/upstox.provider';
import { TwelveDataProvider } from './providers/twelve-data.provider';
import { RedisService } from '../common/redis.service';
import { Quote, OHLCV, SearchResult, MarketMover, TechnicalIndicators } from './providers/provider.interface';
import axios from 'axios';

@Injectable()
export class MarketDataService {
  private readonly logger = new Logger(MarketDataService.name);

  constructor(
    private alpaca: AlpacaProvider,
    private binance: BinanceProvider,
    private upstox: UpstoxProvider,
    private twelveData: TwelveDataProvider,
    private redis: RedisService,
    private config: ConfigService,
  ) {}

  private inferAssetClass(symbol: string, hint?: string): string {
    if (hint) return hint;
    if (symbol.includes('/USDT') || symbol.includes('/BTC') || symbol.includes('-USD')) return 'CRYPTO';
    if (symbol.endsWith('.NS') || symbol.endsWith('.BO')) return 'INDIAN_STOCK';
    const fxPairs = ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];
    if (symbol.includes('/') && fxPairs.some(c => symbol.startsWith(c))) return 'FOREX';
    if (['XAUUSD', 'XAGUSD', 'USOIL', 'UKOIL', 'NGAS'].includes(symbol.toUpperCase())) return 'COMMODITY';
    return 'US_STOCK';
  }

  async getQuote(symbol: string, assetClass?: string): Promise<Quote> {
    const cacheKey = `quote:${symbol}`;
    const cached = await this.redis.getJson<Quote>(cacheKey);
    if (cached) return cached;

    const ac = this.inferAssetClass(symbol, assetClass);
    let quote: Quote;

    try {
      if (ac === 'US_STOCK') {
        quote = await this.alpaca.getQuote(symbol);
      } else if (ac === 'CRYPTO') {
        quote = await this.binance.getQuote(symbol);
      } else if (ac === 'INDIAN_STOCK') {
        quote = await this.upstox.getQuote(symbol);
      } else {
        quote = await this.twelveData.getQuote(symbol);
      }
    } catch (primaryErr) {
      this.logger.warn(`Primary provider failed for ${symbol}, falling back to TwelveData: ${primaryErr.message}`);
      try {
        quote = await this.twelveData.getQuote(symbol);
      } catch (fallbackErr) {
        throw new NotFoundException(`Unable to fetch quote for ${symbol}`);
      }
    }

    await this.redis.setJson(cacheKey, quote, 10);
    return quote;
  }

  async getQuotes(symbols: string[], assetClass?: string): Promise<Quote[]> {
    if (symbols.length === 0) return [];

    const results: Quote[] = [];
    const uncachedSymbols: string[] = [];

    // Check cache first
    for (const sym of symbols) {
      const cached = await this.redis.getJson<Quote>(`quote:${sym}`);
      if (cached) results.push(cached);
      else uncachedSymbols.push(sym);
    }

    if (uncachedSymbols.length === 0) return results;

    const ac = this.inferAssetClass(uncachedSymbols[0], assetClass);

    try {
      let fresh: Quote[];
      if (ac === 'US_STOCK' && this.alpaca.getQuotes) {
        fresh = await this.alpaca.getQuotes(uncachedSymbols);
      } else if (ac === 'CRYPTO' && this.binance.getQuotes) {
        fresh = await this.binance.getQuotes(uncachedSymbols);
      } else {
        fresh = await Promise.all(uncachedSymbols.map(s => this.getQuote(s, assetClass)));
      }

      for (const q of fresh) {
        await this.redis.setJson(`quote:${q.symbol}`, q, 10);
        results.push(q);
      }
    } catch (err) {
      this.logger.error(`getQuotes failed: ${err.message}`);
      const fallback = await Promise.allSettled(uncachedSymbols.map(s => this.twelveData.getQuote(s)));
      fallback.forEach((r, i) => {
        if (r.status === 'fulfilled') results.push(r.value);
      });
    }

    return results;
  }

  async getHistory(symbol: string, timeframe: string, from?: string, to?: string, assetClass?: string): Promise<OHLCV[]> {
    const cacheKey = `history:${symbol}:${timeframe}:${from}:${to}`;
    const cached = await this.redis.getJson<OHLCV[]>(cacheKey);
    if (cached) return cached;

    const ac = this.inferAssetClass(symbol, assetClass);
    let bars: OHLCV[];

    try {
      if (ac === 'US_STOCK') {
        bars = await this.alpaca.getHistory(symbol, timeframe, from, to);
      } else if (ac === 'CRYPTO') {
        bars = await this.binance.getHistory(symbol, timeframe, from, to);
      } else if (ac === 'INDIAN_STOCK') {
        bars = await this.upstox.getHistory(symbol, timeframe, from, to);
      } else {
        bars = await this.twelveData.getHistory(symbol, timeframe, from, to);
      }
    } catch (err) {
      this.logger.warn(`Primary getHistory failed for ${symbol}, falling back: ${err.message}`);
      bars = await this.twelveData.getHistory(symbol, timeframe, from, to);
    }

    await this.redis.setJson(cacheKey, bars, 60);
    return bars;
  }

  async search(query: string, assetClass?: string): Promise<SearchResult[]> {
    const ac = assetClass || 'US_STOCK';
    const results: SearchResult[][] = [];

    try {
      if (ac === 'US_STOCK' && this.alpaca.search) results.push(await this.alpaca.search(query));
      else if (ac === 'CRYPTO' && this.binance.search) results.push(await this.binance.search(query));
      else if (ac === 'INDIAN_STOCK' && this.upstox.search) results.push(await this.upstox.search(query));
      else if (this.twelveData.search) results.push(await this.twelveData.search(query));

      // Always add TwelveData fallback for cross-asset search
      if (ac === 'ALL' && this.twelveData.search) {
        results.push(await this.twelveData.search(query));
      }
    } catch (err) {
      this.logger.warn(`Search failed: ${err.message}`);
    }

    return results.flat().slice(0, 30);
  }

  async getMovers(market: string): Promise<{ gainers: MarketMover[]; losers: MarketMover[] }> {
    const cacheKey = `movers:${market}`;
    const cached = await this.redis.getJson<{ gainers: MarketMover[]; losers: MarketMover[] }>(cacheKey);
    if (cached) return cached;

    let all: MarketMover[] = [];

    try {
      if (market === 'US' && this.alpaca.getMovers) all = await this.alpaca.getMovers();
      else if (market === 'CRYPTO' && this.binance.getMovers) all = await this.binance.getMovers();
      else if (market === 'INDIAN' && this.upstox.getMovers) all = await this.upstox.getMovers();
    } catch (err) {
      this.logger.warn(`getMovers failed for ${market}: ${err.message}`);
    }

    const gainers = all
      .filter(m => parseFloat(m.changePercent) > 0)
      .sort((a, b) => parseFloat(b.changePercent) - parseFloat(a.changePercent))
      .slice(0, 10);

    const losers = all
      .filter(m => parseFloat(m.changePercent) < 0)
      .sort((a, b) => parseFloat(a.changePercent) - parseFloat(b.changePercent))
      .slice(0, 10);

    const result = { gainers, losers };
    await this.redis.setJson(cacheKey, result, 120);
    return result;
  }

  async getNews(symbol: string): Promise<any[]> {
    const cacheKey = `news:${symbol}`;
    const cached = await this.redis.getJson<any[]>(cacheKey);
    if (cached) return cached;

    try {
      const finnhubKey = this.config.get('FINNHUB_API_KEY');
      if (finnhubKey) {
        const to = new Date().toISOString().split('T')[0];
        const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const res = await axios.get(`https://finnhub.io/api/v1/company-news`, {
          params: { symbol, from, to, token: finnhubKey },
          timeout: 10000,
        });
        const news = res.data.slice(0, 20).map((n: any) => ({
          id: n.id?.toString(),
          headline: n.headline,
          summary: n.summary,
          source: n.source,
          url: n.url,
          publishedAt: new Date(n.datetime * 1000).toISOString(),
          sentiment: 'NEUTRAL',
          symbols: [symbol],
        }));
        await this.redis.setJson(cacheKey, news, 300);
        return news;
      }
    } catch (err) {
      this.logger.warn(`Finnhub news failed for ${symbol}: ${err.message}`);
    }

    // Fallback: Twelve Data news (if available)
    return [];
  }

  async getTechnicalIndicators(symbol: string, timeframe: string): Promise<TechnicalIndicators> {
    const cacheKey = `indicators:${symbol}:${timeframe}`;
    const cached = await this.redis.getJson<TechnicalIndicators>(cacheKey);
    if (cached) return cached;

    const indicators = await this.twelveData.getTechnicalIndicators(symbol, timeframe);
    await this.redis.setJson(cacheKey, indicators, 300);
    return indicators;
  }

  async updateCachedQuote(symbol: string, price: string): Promise<void> {
    const cacheKey = `quote:${symbol}`;
    const existing = await this.redis.getJson<Quote>(cacheKey);
    if (existing) {
      const prevPrice = parseFloat(existing.last);
      const newPrice = parseFloat(price);
      const change = (newPrice - parseFloat(existing.open)).toFixed(4);
      const changePercent = parseFloat(existing.open)
        ? (((newPrice - parseFloat(existing.open)) / parseFloat(existing.open)) * 100).toFixed(4)
        : '0';

      await this.redis.setJson(cacheKey, {
        ...existing,
        last: price,
        close: price,
        bid: price,
        ask: price,
        change,
        changePercent,
        timestamp: Date.now(),
      }, 10);
    }
  }
}
