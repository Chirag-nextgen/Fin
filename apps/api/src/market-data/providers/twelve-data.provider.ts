import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import {
  IMarketDataProvider, Quote, OHLCV, SearchResult, MarketMover, TechnicalIndicators,
} from './provider.interface';

@Injectable()
export class TwelveDataProvider implements IMarketDataProvider {
  private readonly logger = new Logger(TwelveDataProvider.name);
  private readonly client: AxiosInstance;
  private readonly apiKey: string;

  constructor(private config: ConfigService) {
    this.apiKey = config.get('TWELVE_DATA_API_KEY') || '';
    this.client = axios.create({
      baseURL: 'https://api.twelvedata.com',
      params: { apikey: this.apiKey },
      timeout: 15000,
    });
  }

  private inferAssetClass(symbol: string): string {
    if (symbol.includes('/')) {
      const pairs = ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'USD'];
      const base = symbol.split('/')[0].toUpperCase();
      const quote = symbol.split('/')[1].toUpperCase();
      if (pairs.includes(base) && pairs.includes(quote)) return 'FOREX';
    }
    if (['XAUUSD', 'XAGUSD', 'USOIL', 'UKOIL', 'NGAS'].includes(symbol.toUpperCase())) return 'COMMODITY';
    if (['BTC', 'ETH', 'BNB', 'SOL', 'XRP'].some(c => symbol.toUpperCase().startsWith(c))) return 'CRYPTO';
    return 'US_STOCK';
  }

  async getQuote(symbol: string): Promise<Quote> {
    try {
      const res = await this.client.get('/quote', { params: { symbol } });
      const d = res.data;

      if (d.status === 'error') throw new Error(d.message);

      const change = (parseFloat(d.close) - parseFloat(d.previous_close)).toString();
      const changePercent = (
        ((parseFloat(d.close) - parseFloat(d.previous_close)) / parseFloat(d.previous_close)) * 100
      ).toString();

      return {
        symbol,
        assetClass: this.inferAssetClass(symbol),
        exchange: d.exchange || 'TWELVE_DATA',
        bid: d.close,
        ask: d.close,
        last: d.close,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume || '0',
        change,
        changePercent,
        timestamp: Date.now(),
        currency: d.currency || 'USD',
      };
    } catch (err) {
      this.logger.error(`TwelveData getQuote failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async getHistory(symbol: string, timeframe: string, from?: string, to?: string): Promise<OHLCV[]> {
    const intervalMap: Record<string, string> = {
      '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min',
      '1h': '1h', '4h': '4h', '1D': '1day', '1W': '1week', '1M': '1month',
    };
    const interval = intervalMap[timeframe] || '1day';

    try {
      const params: Record<string, any> = {
        symbol,
        interval,
        outputsize: 500,
        order: 'ASC',
      };
      if (from) params.start_date = from;
      if (to) params.end_date = to;

      const res = await this.client.get('/time_series', { params });

      if (res.data.status === 'error') throw new Error(res.data.message);

      const values = res.data.values || [];
      return values.map((v: any) => ({
        time: Math.floor(new Date(v.datetime).getTime() / 1000),
        open: parseFloat(v.open),
        high: parseFloat(v.high),
        low: parseFloat(v.low),
        close: parseFloat(v.close),
        volume: parseFloat(v.volume || 0),
      }));
    } catch (err) {
      this.logger.error(`TwelveData getHistory failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    try {
      const res = await this.client.get('/symbol_search', {
        params: { symbol: query, outputsize: 20 },
      });

      return (res.data.data || []).map((item: any) => ({
        symbol: item.symbol,
        name: item.instrument_name,
        assetClass: this.inferAssetClass(item.symbol),
        exchange: item.exchange,
        currency: item.currency,
      }));
    } catch (err) {
      this.logger.warn(`TwelveData search failed: ${err.message}`);
      return [];
    }
  }

  async getTechnicalIndicators(symbol: string, timeframe: string): Promise<TechnicalIndicators> {
    const intervalMap: Record<string, string> = {
      '1m': '1min', '5m': '5min', '15m': '15min', '1h': '1h', '4h': '4h',
      '1D': '1day', '1W': '1week',
    };
    const interval = intervalMap[timeframe] || '1day';
    const params = { symbol, interval, outputsize: 1 };

    const [rsiRes, macdRes, ema20Res, ema50Res, ema200Res, bbRes, atrRes] = await Promise.allSettled([
      this.client.get('/rsi', { params: { ...params, time_period: 14 } }),
      this.client.get('/macd', { params }),
      this.client.get('/ema', { params: { ...params, time_period: 20 } }),
      this.client.get('/ema', { params: { ...params, time_period: 50 } }),
      this.client.get('/ema', { params: { ...params, time_period: 200 } }),
      this.client.get('/bbands', { params }),
      this.client.get('/atr', { params: { ...params, time_period: 14 } }),
    ]);

    const get = (res: PromiseSettledResult<any>, path: string[]) => {
      if (res.status !== 'fulfilled') return null;
      const d = res.value.data;
      if (d.status === 'error') return null;
      let val = d;
      for (const key of path) val = val?.[key];
      return val != null ? parseFloat(val) : null;
    };

    const macd = macdRes.status === 'fulfilled' && macdRes.value.data.values?.[0]
      ? {
          macd: parseFloat(macdRes.value.data.values[0].macd || 0),
          signal: parseFloat(macdRes.value.data.values[0].macd_signal || 0),
          histogram: parseFloat(macdRes.value.data.values[0].macd_hist || 0),
        }
      : null;

    const bb = bbRes.status === 'fulfilled' && bbRes.value.data.values?.[0]
      ? {
          upper: parseFloat(bbRes.value.data.values[0].upper_band || 0),
          middle: parseFloat(bbRes.value.data.values[0].middle_band || 0),
          lower: parseFloat(bbRes.value.data.values[0].lower_band || 0),
        }
      : null;

    return {
      symbol,
      timeframe,
      rsi: get(rsiRes, ['values', '0', 'rsi']),
      macd,
      ema20: get(ema20Res, ['values', '0', 'ema']),
      ema50: get(ema50Res, ['values', '0', 'ema']),
      ema200: get(ema200Res, ['values', '0', 'ema']),
      sma20: null,
      bollingerBands: bb,
      atr: get(atrRes, ['values', '0', 'atr']),
      volume24h: null,
    };
  }

  async getMovers(): Promise<MarketMover[]> {
    // Twelve Data doesn't have a direct movers endpoint — return empty, handled by fallback
    return [];
  }
}
