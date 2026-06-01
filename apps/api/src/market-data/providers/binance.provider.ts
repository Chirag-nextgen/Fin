import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { IMarketDataProvider, Quote, OHLCV, SearchResult, MarketMover } from './provider.interface';

@Injectable()
export class BinanceProvider implements IMarketDataProvider {
  private readonly logger = new Logger(BinanceProvider.name);
  private readonly client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: 'https://api.binance.com/api/v3',
      timeout: 10000,
    });
  }

  private normalizePair(symbol: string): string {
    return symbol.replace('/', '').replace('-', '').toUpperCase();
  }

  async getQuote(symbol: string): Promise<Quote> {
    const pair = this.normalizePair(symbol);
    try {
      const res = await this.client.get('/ticker/24hr', { params: { symbol: pair } });
      const d = res.data;

      return {
        symbol,
        assetClass: 'CRYPTO',
        exchange: 'BINANCE',
        bid: d.bidPrice,
        ask: d.askPrice,
        last: d.lastPrice,
        open: d.openPrice,
        high: d.highPrice,
        low: d.lowPrice,
        close: d.lastPrice,
        volume: d.volume,
        change: d.priceChange,
        changePercent: d.priceChangePercent,
        timestamp: d.closeTime,
        currency: 'USDT',
      };
    } catch (err) {
      this.logger.error(`Binance getQuote failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    try {
      const res = await this.client.get('/ticker/24hr');
      const dataMap = new Map<string, any>(res.data.map((d: any) => [d.symbol, d]));

      return symbols.map((sym) => {
        const pair = this.normalizePair(sym);
        const d = dataMap.get(pair);
        if (!d) {
          return {
            symbol: sym, assetClass: 'CRYPTO', exchange: 'BINANCE',
            bid: '0', ask: '0', last: '0', open: '0', high: '0', low: '0',
            close: '0', volume: '0', change: '0', changePercent: '0',
            timestamp: Date.now(), currency: 'USDT',
          };
        }
        return {
          symbol: sym, assetClass: 'CRYPTO', exchange: 'BINANCE',
          bid: d.bidPrice, ask: d.askPrice, last: d.lastPrice,
          open: d.openPrice, high: d.highPrice, low: d.lowPrice, close: d.lastPrice,
          volume: d.volume, change: d.priceChange, changePercent: d.priceChangePercent,
          timestamp: d.closeTime, currency: 'USDT',
        };
      });
    } catch (err) {
      this.logger.error(`Binance getQuotes failed: ${err.message}`);
      throw err;
    }
  }

  async getHistory(symbol: string, timeframe: string, from?: string, to?: string): Promise<OHLCV[]> {
    const pair = this.normalizePair(symbol);
    const intervalMap: Record<string, string> = {
      '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
      '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '12h': '12h',
      '1D': '1d', '1W': '1w', '1M': '1M',
    };
    const interval = intervalMap[timeframe] || '1d';

    try {
      const params: Record<string, any> = { symbol: pair, interval, limit: 1000 };
      if (from) params.startTime = new Date(from).getTime();
      if (to) params.endTime = new Date(to).getTime();

      const res = await this.client.get('/klines', { params });
      return res.data.map((k: any[]) => ({
        time: Math.floor(k[0] / 1000),
        open: parseFloat(k[1]),
        high: parseFloat(k[2]),
        low: parseFloat(k[3]),
        close: parseFloat(k[4]),
        volume: parseFloat(k[5]),
      }));
    } catch (err) {
      this.logger.error(`Binance getHistory failed for ${symbol}: ${err.message}`);
      throw err;
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    try {
      const res = await this.client.get('/exchangeInfo');
      const q = query.toLowerCase();
      return res.data.symbols
        .filter((s: any) =>
          s.status === 'TRADING' &&
          s.quoteAsset === 'USDT' &&
          (s.baseAsset.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q)),
        )
        .slice(0, 20)
        .map((s: any) => ({
          symbol: `${s.baseAsset}/USDT`,
          name: `${s.baseAsset} / Tether`,
          assetClass: 'CRYPTO',
          exchange: 'BINANCE',
          currency: 'USDT',
        }));
    } catch (err) {
      this.logger.error(`Binance search failed: ${err.message}`);
      return [];
    }
  }

  async getMovers(): Promise<MarketMover[]> {
    try {
      const res = await this.client.get('/ticker/24hr');
      const usdtPairs = res.data
        .filter((d: any) => d.symbol.endsWith('USDT') && parseFloat(d.quoteVolume) > 1000000)
        .sort((a: any, b: any) => Math.abs(parseFloat(b.priceChangePercent)) - Math.abs(parseFloat(a.priceChangePercent)))
        .slice(0, 20);

      return usdtPairs.map((d: any) => {
        const base = d.symbol.replace('USDT', '');
        return {
          symbol: `${base}/USDT`,
          name: base,
          assetClass: 'CRYPTO',
          price: d.lastPrice,
          change: d.priceChange,
          changePercent: d.priceChangePercent,
          volume: d.quoteVolume,
        };
      });
    } catch (err) {
      this.logger.warn(`Binance getMovers failed: ${err.message}`);
      return [];
    }
  }
}
