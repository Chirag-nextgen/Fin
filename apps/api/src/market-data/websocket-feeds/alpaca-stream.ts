import { Logger } from '@nestjs/common';
import * as WebSocket from 'ws';
import { EventEmitter } from 'events';

export class AlpacaStream extends EventEmitter {
  private readonly logger = new Logger(AlpacaStream.name);
  private ws: WebSocket | null = null;
  private subscribedSymbols: Set<string> = new Set();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isConnected = false;
  private isAuthenticated = false;
  private quoteCallbacks: Array<(quote: any) => void> = [];
  private readonly url = 'wss://stream.data.alpaca.markets/v2/iex';

  constructor(
    private readonly apiKey: string,
    private readonly secretKey: string,
  ) {
    super();
  }

  connect() {
    if (this.ws) {
      this.ws.terminate();
    }

    this.logger.log('Connecting to Alpaca stream...');
    this.ws = new WebSocket(this.url);

    this.ws.on('open', () => {
      this.logger.log('Alpaca WS opened, authenticating...');
      this.ws!.send(
        JSON.stringify({
          action: 'auth',
          key: this.apiKey,
          secret: this.secretKey,
        }),
      );
    });

    this.ws.on('message', (data: WebSocket.RawData) => {
      try {
        const messages = JSON.parse(data.toString());
        for (const msg of Array.isArray(messages) ? messages : [messages]) {
          this.handleMessage(msg);
        }
      } catch (err) {
        this.logger.warn(`Failed to parse Alpaca message: ${err.message}`);
      }
    });

    this.ws.on('error', (err) => {
      this.logger.error(`Alpaca WS error: ${err.message}`);
    });

    this.ws.on('close', (code, reason) => {
      this.logger.warn(`Alpaca WS closed: ${code} ${reason}`);
      this.isConnected = false;
      this.isAuthenticated = false;
      this.scheduleReconnect();
    });
  }

  private handleMessage(msg: any) {
    if (msg.T === 'success' && msg.msg === 'connected') {
      this.logger.log('Alpaca WS connected');
    } else if (msg.T === 'success' && msg.msg === 'authenticated') {
      this.logger.log('Alpaca WS authenticated');
      this.isAuthenticated = true;
      this.isConnected = true;
      this.resubscribeAll();
    } else if (msg.T === 'error') {
      this.logger.error(`Alpaca auth error: ${msg.msg}`);
    } else if (msg.T === 'q') {
      // Quote update
      const quote = {
        symbol: msg.S,
        bid: msg.bp,
        ask: msg.ap,
        bidSize: msg.bs,
        askSize: msg.as,
        last: (msg.bp + msg.ap) / 2,
        price: (msg.bp + msg.ap) / 2,
        timestamp: new Date(msg.t).getTime(),
        assetClass: 'US_STOCK',
        exchange: 'ALPACA_IEX',
        currency: 'USD',
      };
      this.emit('quote', quote);
      this.quoteCallbacks.forEach((cb) => cb(quote));
    } else if (msg.T === 't') {
      // Trade update
      const quote = {
        symbol: msg.S,
        price: msg.p,
        last: msg.p,
        volume: msg.s,
        timestamp: new Date(msg.t).getTime(),
        assetClass: 'US_STOCK',
        exchange: 'ALPACA_IEX',
        currency: 'USD',
      };
      this.emit('trade', quote);
      this.quoteCallbacks.forEach((cb) => cb(quote));
    }
  }

  private resubscribeAll() {
    if (this.subscribedSymbols.size > 0) {
      const symbols = Array.from(this.subscribedSymbols);
      this.sendSubscription(symbols);
    }
  }

  private sendSubscription(symbols: string[]) {
    if (!this.isAuthenticated || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        action: 'subscribe',
        quotes: symbols,
        trades: symbols,
      }),
    );
  }

  subscribe(symbols: string[]) {
    const newSymbols = symbols.filter((s) => !this.subscribedSymbols.has(s));
    newSymbols.forEach((s) => this.subscribedSymbols.add(s));

    if (!this.isConnected) {
      this.connect();
    } else {
      this.sendSubscription(newSymbols);
    }
  }

  unsubscribe(symbols: string[]) {
    symbols.forEach((s) => this.subscribedSymbols.delete(s));
    if (this.isAuthenticated && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          action: 'unsubscribe',
          quotes: symbols,
          trades: symbols,
        }),
      );
    }
  }

  onQuote(callback: (quote: any) => void) {
    this.quoteCallbacks.push(callback);
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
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
