import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { IMarketDataProvider, Quote, OHLCV, SearchResult, MarketMover } from './provider.interface';

@Injectable()
export class AlpacaProvider implements IMarketDataProvider {
  private readonly logger = new Logger(AlpacaProvider.name);
  private readonly dataClient: AxiosInstance;
  private readonly tradingClient: AxiosInstance;

  constructor(private config: ConfigService) {
    const headers = {
      'APCA-API-KEY-ID': config.get('ALPACA_API_KEY') || '',
      'APCA-API-SECRET-KEY': config.get('ALPACA_SECRET_KEY') || '',
    };

    this.dataClient = axios.create({
      baseURL: config.get('ALPACA_DATA_URL') || 'https://data.alpaca.markets/v2',
      headers,
      timeout: 10000,
    });

    this.tradingClient = axios.create({
      baseURL: config.get('ALPACA_BASE_URL') || 'https://paper-api.alpaca.markets/v2',
      headers,
      timeout: 10000,
    });
  }

  async getQuote(symbol: string): Promise<Quote> {
    try {
      const [quotesRes, barsRes] = await Promise.allSettled([
        this.dataClient.get('/stocks/quotes/latest', { params: { symbols: symbol, feed: 'iex' } }),
        this.dataClient.get('/stocks/bars/latest', { params: { symbols: symbol, feed: 'iex' } }),
      ]);

      const quoteData = quotesRes.status === 'fulfilled'
        ? quotesRes.value.data.quotes?.[symbol]
        : null;
      const barData = barsRes.status === 'fulfilled'
        ? barsRes.value.data.bars?.[symbol]
        : null;

      const last = quoteData ? String((quoteData.ap + quoteData.bp) / 2) : barData?.c?.toString() || '0';
      const open = barData?.o?.toString() || '0';
      const high = barData?.h?.toString() || '0';
      const low = barData?.l?.toString() || '0';
      const close = barData?.c?.toString() || '0';
      const volume = barData?.v?.toString() || '0';
      const prev = barData?.vw?.toString() || close;
      const change = barData ? String(barData.c - barData.vw) : '0';
      const changePercent = barData && barData.vw
        ? String(((barData.c - barData.vw) / barData.vw) * 100)
        : '0';

      return {
        symbol,
        assetClass: 'US_STOCK',
        exchange: 'NASDAQ',
        bid: quoteData?.bp?.toString() || last,
        ask: quoteData?.ap?.toString() || last,
        last,
        open,
        high,
        low,
        close,
        volume,
        change,
        changePercent,
        timestamp: Date.now(),
        currency: 'USD',
      };
    } catch (err) {
      this.logger.error(`Alpaca getQuote failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    try {
      const symbolList = symbols.join(',');
      const [quotesRes, barsRes] = await Promise.allSettled([
        this.dataClient.get('/stocks/quotes/latest', { params: { symbols: symbolList, feed: 'iex' } }),
        this.dataClient.get('/stocks/bars/latest', { params: { symbols: symbolList, feed: 'iex' } }),
      ]);

      const quotes = quotesRes.status === 'fulfilled' ? quotesRes.value.data.quotes || {} : {};
      const bars = barsRes.status === 'fulfilled' ? barsRes.value.data.bars || {} : {};

      return symbols.map((sym) => {
        const q = quotes[sym];
        const b = bars[sym];
        const last = q ? String((q.ap + q.bp) / 2) : b?.c?.toString() || '0';
        const change = b ? String(b.c - b.vw) : '0';
        const changePercent = b && b.vw ? String(((b.c - b.vw) / b.vw) * 100) : '0';

        return {
          symbol: sym,
          assetClass: 'US_STOCK',
          exchange: 'NASDAQ',
          bid: q?.bp?.toString() || last,
          ask: q?.ap?.toString() || last,
          last,
          open: b?.o?.toString() || '0',
          high: b?.h?.toString() || '0',
          low: b?.l?.toString() || '0',
          close: b?.c?.toString() || '0',
          volume: b?.v?.toString() || '0',
          change,
          changePercent,
          timestamp: Date.now(),
          currency: 'USD',
        };
      });
    } catch (err) {
      this.logger.error(`Alpaca getQuotes failed: ${err.message}`);
      throw err;
    }
  }

  async getHistory(symbol: string, timeframe: string, from?: string, to?: string): Promise<OHLCV[]> {
    const intervalMap: Record<string, string> = {
      '1m': '1Min', '5m': '5Min', '15m': '15Min', '30m': '30Min',
      '1h': '1Hour', '4h': '4Hour', '1D': '1Day', '1W': '1Week',
    };
    const alpacaTimeframe = intervalMap[timeframe] || '1Day';

    const now = new Date();
    const params: Record<string, string> = {
      timeframe: alpacaTimeframe,
      feed: 'iex',
      limit: '1000',
    };

    if (from) params.start = from;
    else {
      const defaultFrom = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      params.start = defaultFrom.toISOString().split('T')[0];
    }
    if (to) params.end = to;

    try {
      const res = await this.dataClient.get(`/stocks/bars`, {
        params: { ...params, symbols: symbol },
      });

      const bars = res.data.bars?.[symbol] || [];
      return bars.map((b: any) => ({
        time: Math.floor(new Date(b.t).getTime() / 1000),
        open: b.o,
        high: b.h,
        low: b.l,
        close: b.c,
        volume: b.v,
      }));
    } catch (err) {
      this.logger.error(`Alpaca getHistory failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    try {
      const res = await this.tradingClient.get('/assets', {
        params: { status: 'active', asset_class: 'us_equity' },
      });

      const q = query.toLowerCase();
      return res.data
        .filter((a: any) =>
          a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q),
        )
        .slice(0, 20)
        .map((a: any) => ({
          symbol: a.symbol,
          name: a.name,
          assetClass: 'US_STOCK',
          exchange: a.exchange,
          currency: 'USD',
        }));
    } catch (err) {
      this.logger.error(`Alpaca search failed: ${err.message}`);
      return [];
    }
  }

  async getMovers(): Promise<MarketMover[]> {
    try {
      const res = await axios.get('https://data.alpaca.markets/v1beta1/screener/stocks/movers', {
        headers: {
          'APCA-API-KEY-ID': this.config.get('ALPACA_API_KEY') || '',
          'APCA-API-SECRET-KEY': this.config.get('ALPACA_SECRET_KEY') || '',
        },
        params: { top: 10 },
        timeout: 10000,
      });

      const gainers = (res.data.gainers || []).map((s: any) => ({
        symbol: s.symbol,
        name: s.symbol,
        assetClass: 'US_STOCK',
        price: s.price?.toString() || '0',
        change: s.change?.toString() || '0',
        changePercent: s.percent_change?.toString() || '0',
        volume: s.volume?.toString() || '0',
      }));

      const losers = (res.data.losers || []).map((s: any) => ({
        symbol: s.symbol,
        name: s.symbol,
        assetClass: 'US_STOCK',
        price: s.price?.toString() || '0',
        change: s.change?.toString() || '0',
        changePercent: s.percent_change?.toString() || '0',
        volume: s.volume?.toString() || '0',
      }));

      return [...gainers, ...losers];
    } catch (err) {
      this.logger.warn(`Alpaca getMovers failed: ${err.message}`);
      return [];
    }
  }
}
