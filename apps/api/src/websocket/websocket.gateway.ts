import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { AlpacaStream } from '../market-data/websocket-feeds/alpaca-stream';
import { BinanceStream } from '../market-data/websocket-feeds/binance-stream';

@Injectable()
@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class WebsocketGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketGateway.name);

  // symbol -> Set<socketId>
  private symbolSubscriptions: Map<string, Set<string>> = new Map();
  // socketId -> Set<symbol>
  private clientSymbols: Map<string, Set<string>> = new Map();
  // socketId -> accountId
  private clientAccounts: Map<string, string> = new Map();
  // accountId -> Set<socketId>
  private accountSubscriptions: Map<string, Set<string>> = new Map();

  private alpacaStream: AlpacaStream;
  private binanceStream: BinanceStream;

  private ordersService: any; // injected later to avoid circular dep
  private notificationsService: any;

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {
    // Initialize streams
    this.alpacaStream = new AlpacaStream(
      configService.get('ALPACA_API_KEY') || '',
      configService.get('ALPACA_SECRET_KEY') || '',
    );

    this.binanceStream = new BinanceStream();

    // Wire quote events to fan-out
    this.alpacaStream.onQuote((quote) => {
      this.fanOutQuote(quote);
    });

    this.binanceStream.onTicker((ticker) => {
      this.fanOutQuote(ticker);
    });
  }

  setOrdersService(service: any) {
    this.ordersService = service;
  }

  setNotificationsService(service: any) {
    this.notificationsService = service;
  }

  afterInit(server: Server) {
    this.logger.log('WebSocket gateway initialized');
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth as any)?.token ||
        client.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.emit('error', { message: 'Authentication required' });
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token, {
        secret: this.configService.get('JWT_SECRET') || 'fallback-secret-change-in-prod',
      });

      (client as any).userId = payload.sub;
      this.clientSymbols.set(client.id, new Set());
      this.logger.log(`Client connected: ${client.id} (user: ${payload.sub})`);
    } catch (err) {
      this.logger.warn(`Auth failed for client ${client.id}: ${err.message}`);
      client.emit('error', { message: 'Invalid authentication token' });
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);

    // Clean up symbol subscriptions
    const symbols = this.clientSymbols.get(client.id) || new Set();
    for (const symbol of symbols) {
      const subs = this.symbolSubscriptions.get(symbol);
      if (subs) {
        subs.delete(client.id);
        if (subs.size === 0) {
          this.symbolSubscriptions.delete(symbol);
          // Optionally unsubscribe from upstream
        }
      }
    }
    this.clientSymbols.delete(client.id);

    // Clean up account subscriptions
    const accountId = this.clientAccounts.get(client.id);
    if (accountId) {
      const accountSubs = this.accountSubscriptions.get(accountId);
      if (accountSubs) {
        accountSubs.delete(client.id);
        if (accountSubs.size === 0) {
          this.accountSubscriptions.delete(accountId);
        }
      }
      this.clientAccounts.delete(client.id);
    }
  }

  @SubscribeMessage('subscribe_quotes')
  handleSubscribeQuotes(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { symbols: string[] },
  ) {
    const symbols = data?.symbols || [];
    const clientSyms = this.clientSymbols.get(client.id) || new Set();

    const newUsStocks: string[] = [];
    const newCrypto: string[] = [];

    for (const symbol of symbols) {
      if (!clientSyms.has(symbol)) {
        clientSyms.add(symbol);
        if (!this.symbolSubscriptions.has(symbol)) {
          this.symbolSubscriptions.set(symbol, new Set());
        }
        this.symbolSubscriptions.get(symbol)!.add(client.id);

        if (symbol.includes('/')) {
          newCrypto.push(symbol);
        } else {
          newUsStocks.push(symbol);
        }
      }
    }

    this.clientSymbols.set(client.id, clientSyms);

    // Subscribe to upstream streams
    if (newUsStocks.length > 0) {
      try {
        this.alpacaStream.subscribe(newUsStocks);
      } catch (err) {
        this.logger.warn(`Alpaca subscribe error: ${err.message}`);
      }
    }

    if (newCrypto.length > 0) {
      try {
        this.binanceStream.subscribe(newCrypto);
      } catch (err) {
        this.logger.warn(`Binance subscribe error: ${err.message}`);
      }
    }

    client.emit('subscribed', { symbols });
    this.logger.log(`Client ${client.id} subscribed to: ${symbols.join(', ')}`);
  }

  @SubscribeMessage('unsubscribe_quotes')
  handleUnsubscribeQuotes(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { symbols: string[] },
  ) {
    const symbols = data?.symbols || [];
    const clientSyms = this.clientSymbols.get(client.id) || new Set();

    for (const symbol of symbols) {
      clientSyms.delete(symbol);
      const subs = this.symbolSubscriptions.get(symbol);
      if (subs) {
        subs.delete(client.id);
        if (subs.size === 0) {
          this.symbolSubscriptions.delete(symbol);
        }
      }
    }

    client.emit('unsubscribed', { symbols });
  }

  @SubscribeMessage('subscribe_portfolio')
  handleSubscribePortfolio(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { accountId: string },
  ) {
    const { accountId } = data;
    if (!accountId) return;

    this.clientAccounts.set(client.id, accountId);
    if (!this.accountSubscriptions.has(accountId)) {
      this.accountSubscriptions.set(accountId, new Set());
    }
    this.accountSubscriptions.get(accountId)!.add(client.id);

    client.emit('portfolio_subscribed', { accountId });
  }

  private async fanOutQuote(quote: any) {
    const symbol = quote.symbol;
    const subscribers = this.symbolSubscriptions.get(symbol);

    if (subscribers && subscribers.size > 0) {
      this.server.to(Array.from(subscribers)).emit('quote_update', quote);
    }

    // Check pending orders when price updates
    if (this.ordersService && quote.price) {
      try {
        await this.ordersService.checkPendingOrders(symbol, quote.price);
      } catch (err) {
        this.logger.warn(`checkPendingOrders error for ${symbol}: ${err.message}`);
      }
    }

    // Check price alerts
    if (this.notificationsService && quote.price) {
      try {
        await this.notificationsService.checkAlerts(symbol, quote.price);
      } catch (err) {
        this.logger.warn(`checkAlerts error for ${symbol}: ${err.message}`);
      }
    }
  }

  emitOrderUpdate(accountId: string, order: any) {
    const sockets = this.accountSubscriptions.get(accountId);
    if (sockets && sockets.size > 0) {
      this.server.to(Array.from(sockets)).emit('order_update', order);
    }
  }

  emitPortfolioUpdate(accountId: string, data: any) {
    const sockets = this.accountSubscriptions.get(accountId);
    if (sockets && sockets.size > 0) {
      this.server.to(Array.from(sockets)).emit('portfolio_update', data);
    }
  }

  emitAlertTriggered(userId: string, alert: any) {
    // Find sockets for this user
    this.server.emit(`alert:${userId}`, alert); // User-specific room
    this.server.emit('alert_triggered', alert);
  }
}
