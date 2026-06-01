import { Logger } from '@nestjs/common';
import * as WebSocket from 'ws';
import { EventEmitter } from 'events';

export class BinanceStream extends EventEmitter {
  private readonly logger = new Logger(BinanceStream.name);
  private ws: WebSocket | null = null;
  private subscribedSymbols: Set<string> = new Set();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private tickerCallbacks: Array<(ticker: any) => void> = [];
  private readonly baseUrl = 'wss://stream.binance.com:9443/ws';

  private normalizePair(symbol: string): string {
    return symbol.replace('/', '').replace('-', '').toLowerCase();
  }

  private buildStreamUrl(symbols: string[]): string {
    const streams = symbols.map((s) => `${this.normalizePair(s)}@miniTicker`);
    return `${this.baseUrl}/${streams.join('/')}`;
  }

  connect(symbols: string[]) {
    if (this.ws) {
      this.ws.terminate();
    }

    if (symbols.length === 0) return;

    const url = this.buildStreamUrl(symbols);
    this.logger.log(`Connecting to Binance stream for ${symbols.length} symbols`);
    this.ws = new WebSocket(url);

    this.ws.on('open', () => {
      this.logger.log('Binance WS opened');
    });

    this.ws.on('message', (data: WebSocket.RawData) => {
      try {
        const msg = JSON.parse(data.toString());
        this.handleMessage(msg);
      } catch (err) {
        this.logger.warn(`Failed to parse Binance message: ${err.message}`);
      }
    });

    this.ws.on('error', (err) => {
      this.logger.error(`Binance WS error: ${err.message}`);
    });

    this.ws.on('close', (code, reason) => {
      this.logger.warn(`Binance WS closed: ${code} ${reason}`);
      this.scheduleReconnect();
    });
  }

  private handleMessage(msg: any) {
    if (!msg.s) return;

    // Mini ticker format
    const base = msg.s.replace('USDT', '').replace('BTC', '');
    const quoteAsset = msg.s.endsWith('USDT') ? 'USDT' : msg.s.endsWith('BTC') ? 'BTC' : '';
    const baseAsset = msg.s.replace(quoteAsset, '');

    const ticker = {
      symbol: `${baseAsset}/${quoteAsset}`,
      rawSymbol: msg.s,
      price: parseFloat(msg.c),
      last: parseFloat(msg.c),
      open: parseFloat(msg.o),
      high: parseFloat(msg.h),
      low: parseFloat(msg.l),
      volume: parseFloat(msg.v),
      quoteVolume: parseFloat(msg.q),
      change: parseFloat(msg.c) - parseFloat(msg.o),
      changePercent: (((parseFloat(msg.c) - parseFloat(msg.o)) / parseFloat(msg.o)) * 100).toFixed(2),
      timestamp: msg.E,
      assetClass: 'CRYPTO',
      exchange: 'BINANCE',
      currency: quoteAsset,
    };

    this.emit('ticker', ticker);
    this.tickerCallbacks.forEach((cb) => cb(ticker));
  }

  subscribe(symbols: string[]) {
    const newSymbols = symbols.filter((s) => !this.subscribedSymbols.has(s));
    if (newSymbols.length === 0) return;

    newSymbols.forEach((s) => this.subscribedSymbols.add(s));

    // Reconnect with all symbols (Binance stream URL includes all symbols)
    this.connect(Array.from(this.subscribedSymbols));
  }

  unsubscribe(symbols: string[]) {
    symbols.forEach((s) => this.subscribedSymbols.delete(s));
    const remaining = Array.from(this.subscribedSymbols);
    if (remaining.length > 0) {
      this.connect(remaining);
    } else {
      this.disconnect();
    }
  }

  onTicker(callback: (ticker: any) => void) {
    this.tickerCallbacks.push(callback);
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.subscribedSymbols.size > 0) {
        this.connect(Array.from(this.subscribedSymbols));
      }
    }, 5000);
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.terminate();
      this.ws = null;
    }
  }
}
