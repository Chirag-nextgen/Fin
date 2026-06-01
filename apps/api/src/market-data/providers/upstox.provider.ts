import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { IMarketDataProvider, Quote, OHLCV, SearchResult, MarketMover } from './provider.interface';

@Injectable()
export class UpstoxProvider implements IMarketDataProvider {
  private readonly logger = new Logger(UpstoxProvider.name);
  private readonly client: AxiosInstance;

  constructor(private config: ConfigService) {
    this.client = axios.create({
      baseURL: 'https://api.upstox.com/v2',
      headers: {
        Authorization: `Bearer ${config.get('UPSTOX_ACCESS_TOKEN') || ''}`,
        Accept: 'application/json',
      },
      timeout: 10000,
    });
  }

  private toInstrumentKey(symbol: string): string {
    // Accept "RELIANCE", "RELIANCE.NS", "NSE_EQ|RELIANCE"
    if (symbol.startsWith('NSE_EQ|') || symbol.startsWith('BSE_EQ|')) return symbol;
    const base = symbol.replace('.NS', '').replace('.BO', '');
    const exchange = symbol.endsWith('.BO') ? 'BSE_EQ' : 'NSE_EQ';
    return `${exchange}|${base}`;
  }

  async getQuote(symbol: string): Promise<Quote> {
    const key = this.toInstrumentKey(symbol);
    try {
      const res = await this.client.get('/market-quote/quotes', {
        params: { instrument_key: key },
      });

      const data = res.data.data?.[key];
      if (!data) throw new Error(`No data returned for ${symbol}`);

      const ohlc = data.ohlc;
      const last = data.last_price?.toString() || '0';
      const close = ohlc?.close?.toString() || last;
      const change = (data.last_price - ohlc?.close)?.toString() || '0';
      const changePercent = ohlc?.close
        ? (((data.last_price - ohlc.close) / ohlc.close) * 100).toString()
        : '0';

      return {
        symbol,
        assetClass: 'INDIAN_STOCK',
        exchange: key.startsWith('BSE') ? 'BSE' : 'NSE',
        bid: data.depth?.buy?.[0]?.price?.toString() || last,
        ask: data.depth?.sell?.[0]?.price?.toString() || last,
        last,
        open: ohlc?.open?.toString() || '0',
        high: ohlc?.high?.toString() || '0',
        low: ohlc?.low?.toString() || '0',
        close,
        volume: data.volume?.toString() || '0',
        change,
        changePercent,
        timestamp: Date.now(),
        currency: 'INR',
      };
    } catch (err) {
      this.logger.error(`Upstox getQuote failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async getHistory(symbol: string, timeframe: string, from?: string, to?: string): Promise<OHLCV[]> {
    const key = encodeURIComponent(this.toInstrumentKey(symbol));
    const intervalMap: Record<string, string> = {
      '1m': '1minute', '5m': '5minute', '15m': '15minute', '30m': '30minute',
      '1h': '60minute', '1D': 'day', '1W': 'week', '1M': 'month',
    };
    const interval = intervalMap[timeframe] || 'day';

    const today = new Date();
    const toDate = to || today.toISOString().split('T')[0];
    const fromDate = from || new Date(today.getTime() - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    try {
      const res = await this.client.get(
        `/historical-candle/${key}/${interval}/${toDate}/${fromDate}`,
      );

      const candles = res.data.data?.candles || [];
      return candles.map((c: any[]) => ({
        time: Math.floor(new Date(c[0]).getTime() / 1000),
        open: c[1],
        high: c[2],
        low: c[3],
        close: c[4],
        volume: c[5],
      }));
    } catch (err) {
      this.logger.error(`Upstox getHistory failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    try {
      const res = await this.client.get('/market-quote/search', {
        params: { query, instrument_type: 'EQ' },
      });

      return (res.data.data || []).slice(0, 20).map((item: any) => ({
        symbol: item.trading_symbol,
        name: item.name,
        assetClass: 'INDIAN_STOCK',
        exchange: item.exchange,
        currency: 'INR',
      }));
    } catch (err) {
      this.logger.warn(`Upstox search failed: ${err.message}`);
      return [];
    }
  }

  async getMovers(): Promise<MarketMover[]> {
    try {
      // Upstox top gainers/losers endpoint
      const res = await this.client.get('/market-quote/top-gainers-losers', {
        params: { index: 'NSE50' },
      });

      const gainers = (res.data.data?.gainers || []).map((s: any) => ({
        symbol: s.trading_symbol,
        name: s.name || s.trading_symbol,
        assetClass: 'INDIAN_STOCK',
        price: s.last_price?.toString() || '0',
        change: s.net_change?.toString() || '0',
        changePercent: s.percent_change?.toString() || '0',
        volume: s.volume?.toString() || '0',
      }));

      const losers = (res.data.data?.losers || []).map((s: any) => ({
        symbol: s.trading_symbol,
        name: s.name || s.trading_symbol,
        assetClass: 'INDIAN_STOCK',
        price: s.last_price?.toString() || '0',
        change: s.net_change?.toString() || '0',
        changePercent: s.percent_change?.toString() || '0',
        volume: s.volume?.toString() || '0',
      }));

      return [...gainers, ...losers];
    } catch (err) {
      this.logger.warn(`Upstox getMovers failed: ${err.message}`);
      return [];
    }
  }
}
