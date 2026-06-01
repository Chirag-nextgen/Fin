// Asset types
export type AssetClass = 'US_STOCK' | 'INDIAN_STOCK' | 'CRYPTO' | 'FOREX' | 'COMMODITY';
export type Exchange = 'NASDAQ' | 'NYSE' | 'NSE' | 'BSE' | 'BINANCE' | 'FOREX' | 'COMMODITY';
export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT';
export type OrderStatus = 'PENDING' | 'OPEN' | 'FILLED' | 'PARTIALLY_FILLED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED';
export type TimeInForce = 'DAY' | 'GTC' | 'IOC' | 'FOK';
export type PositionSide = 'LONG' | 'SHORT';

// Market data
export interface Quote {
  symbol: string;
  assetClass: AssetClass;
  exchange: Exchange;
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
}

export interface OHLCV {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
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
  sma50: number | null;
  bollingerBands: { upper: number; middle: number; lower: number } | null;
  atr: number | null;
  volume24h: string | null;
}

export interface MarketMover {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  price: string;
  change: string;
  changePercent: string;
  volume: string;
}

export interface NewsItem {
  id: string;
  headline: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  symbols: string[];
}

// Auth
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// Account
export interface VirtualAccount {
  id: string;
  userId: string;
  name: string;
  currency: string;
  cashBalance: string;
  totalValue: string;
  totalInvested: string;
  unrealizedPnl: string;
  realizedPnl: string;
  dayPnl: string;
  dayPnlPercent: string;
  totalReturn: string;
  totalReturnPercent: string;
  createdAt: string;
}

// Orders
export interface Order {
  id: string;
  accountId: string;
  symbol: string;
  assetClass: AssetClass;
  exchange: Exchange;
  side: OrderSide;
  type: OrderType;
  status: OrderStatus;
  timeInForce: TimeInForce;
  qty: string;
  filledQty: string;
  limitPrice?: string;
  stopPrice?: string;
  avgFillPrice?: string;
  commission: string;
  totalValue?: string;
  currency: string;
  submittedAt: string;
  filledAt?: string;
  cancelledAt?: string;
  clientOrderId?: string;
  notes?: string;
}

export interface CreateOrderRequest {
  accountId: string;
  symbol: string;
  assetClass: AssetClass;
  side: OrderSide;
  type: OrderType;
  timeInForce: TimeInForce;
  qty: string;
  limitPrice?: string;
  stopPrice?: string;
  notional?: string;
}

// Portfolio
export interface Position {
  id: string;
  accountId: string;
  symbol: string;
  assetClass: AssetClass;
  exchange: Exchange;
  side: PositionSide;
  qty: string;
  avgEntryPrice: string;
  currentPrice: string;
  marketValue: string;
  costBasis: string;
  unrealizedPnl: string;
  unrealizedPnlPercent: string;
  dayPnl: string;
  dayPnlPercent: string;
  currency: string;
  openedAt: string;
  updatedAt: string;
}

export interface PortfolioSnapshot {
  date: string;
  totalValue: string;
  cashBalance: string;
  investedValue: string;
  dailyReturn: string;
  cumulativeReturn: string;
}

export interface PortfolioStats {
  totalReturn: string;
  totalReturnPercent: string;
  dayReturn: string;
  dayReturnPercent: string;
  bestDay: string;
  worstDay: string;
  winRate: string;
  sharpeRatio: string;
  maxDrawdown: string;
  avgWin: string;
  avgLoss: string;
  totalTrades: number;
  profitableTrades: number;
}

// AI Agent
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
}

export interface AIStreamChunk {
  type: 'text' | 'tool_call' | 'tool_result' | 'done' | 'error';
  content?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;
  error?: string;
}

// WebSocket events
export interface WsQuoteUpdate {
  type: 'QUOTE_UPDATE';
  symbol: string;
  data: Quote;
}

export interface WsOrderUpdate {
  type: 'ORDER_UPDATE';
  orderId: string;
  data: Order;
}

export interface WsPortfolioUpdate {
  type: 'PORTFOLIO_UPDATE';
  accountId: string;
  positions: Position[];
  account: VirtualAccount;
}

export interface WsAlert {
  type: 'ALERT';
  alertId: string;
  symbol: string;
  message: string;
  triggeredAt: string;
}

export type WsEvent = WsQuoteUpdate | WsOrderUpdate | WsPortfolioUpdate | WsAlert;

// Watchlist
export interface Watchlist {
  id: string;
  userId: string;
  name: string;
  items: WatchlistItem[];
  createdAt: string;
}

export interface WatchlistItem {
  id: string;
  watchlistId: string;
  symbol: string;
  assetClass: AssetClass;
  exchange: Exchange;
  addedAt: string;
}

// Alerts
export interface PriceAlert {
  id: string;
  userId: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW' | 'PERCENT_CHANGE';
  targetPrice?: string;
  percentChange?: string;
  isActive: boolean;
  triggeredAt?: string;
  createdAt: string;
}

// Pagination
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

// API Response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
