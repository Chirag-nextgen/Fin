# Fin — Paper Trading Platform

> Practice trading across US stocks, Indian equities, crypto, forex, and commodities with virtual money against **real-time prices** — guided by an AI market analyst powered by Gemini.

---

## Features

| Category | What's included |
|----------|----------------|
| **Paper Trading** | Market, limit, stop, stop-limit orders • Fractional shares/crypto • Realistic slippage • Optional commissions |
| **Asset Classes** | US Stocks (NYSE/NASDAQ) • Indian Stocks (NSE/BSE) • Crypto (Binance) • Forex • Commodities |
| **Real-Time Data** | WebSocket price feeds • Price-flash animations • Live P&L |
| **Charts** | TradingView Lightweight Charts • Multi-timeframe candlesticks • EMA/BB/MACD overlays |
| **AI Analyst** | Gemini-powered with function calling • Portfolio-aware • Streaming responses |
| **Portfolio** | Positions, P&L, equity curve • Sharpe ratio, win rate, max drawdown |
| **Watchlists** | Multiple watchlists • Live prices • Price alerts |
| **Auth** | JWT + refresh tokens • MFA-ready |

---

## Architecture

```
fin/
├── apps/
│   ├── api/          # NestJS backend (port 3001)
│   │   ├── src/auth/              # JWT auth service
│   │   ├── src/accounts/          # Virtual wallet management
│   │   ├── src/market-data/       # Aggregated market data
│   │   │   └── providers/         # Alpaca · Binance · Upstox · TwelveData
│   │   ├── src/orders/            # Paper trading engine
│   │   ├── src/portfolio/         # Positions, P&L, analytics
│   │   ├── src/ai-agent/          # Gemini API + function calling
│   │   ├── src/websocket/         # Socket.io fan-out gateway
│   │   └── src/notifications/     # Price alerts
│   └── web/          # Next.js 14 frontend (port 3000)
│       ├── src/app/(auth)/        # Login / Register
│       ├── src/app/(app)/         # Authenticated app shell
│       │   ├── dashboard/         # Portfolio overview
│       │   ├── markets/           # Market screener
│       │   ├── trade/[symbol]/    # Trading view + order form
│       │   ├── portfolio/         # Deep portfolio analytics
│       │   ├── orders/            # Order history
│       │   └── watchlists/        # Watchlist management
│       ├── src/components/
│       │   ├── charts/            # CandlestickChart, MiniSparkline
│       │   ├── trading/           # OrderForm, PriceDisplay
│       │   ├── portfolio/         # PositionCard, EquityChart
│       │   └── ai/                # AIPanel (slide-in), AIButton
│       └── src/lib/
│           ├── api/               # Axios API clients
│           ├── store/             # Zustand stores
│           └── websocket/         # Socket.io hooks
└── packages/
    └── shared/       # TypeScript types shared by api + web
```

### Provider failover chain

| Asset Class | Primary | Secondary | Fallback |
|-------------|---------|-----------|---------|
| US Stocks | Alpaca Market Data | Twelve Data | — |
| Indian Stocks | Upstox (NSE/BSE) | Twelve Data | — |
| Crypto | Binance WebSocket | Twelve Data | — |
| Forex | Twelve Data | — | — |
| Commodities | Twelve Data | — | — |

All providers implement a common `IMarketDataProvider` interface — swap them by changing `market-data.service.ts` routing logic.

---

## Quick Start

### Prerequisites
- Node.js 20+
- Docker + Docker Compose
- API keys (see below)

### 1. Clone and install
```bash
git clone <repo>
cd fin
npm install
```

### 2. Configure environment
```bash
cp .env.example apps/api/.env
# Edit apps/api/.env with your API keys
cp apps/web/.env.local.example apps/web/.env.local
```

### 3. Start infrastructure (Postgres + Redis)
```bash
docker-compose up -d postgres redis
```

### 4. Run database migrations + seed
```bash
npm run db:migrate
npm run db:seed
```

### 5. Start development servers
```bash
npm run dev
# API: http://localhost:3001
# Web: http://localhost:3000
# Swagger: http://localhost:3001/api/docs
```

### Demo account
After seeding, log in with:
- **Email:** `demo@fin.app`
- **Password:** `Demo1234!`
- **Starting balance:** $100,000 USD

---

## API Keys Setup

### Alpaca (US Stocks — required)
1. Sign up at [alpaca.markets](https://alpaca.markets) (free)
2. Go to Paper Trading → API Keys
3. Copy Key ID → `ALPACA_API_KEY`, Secret → `ALPACA_SECRET_KEY`

### Binance (Crypto — public endpoints, no key required for quotes)
- For authenticated endpoints: [binance.com/en/my/settings/api-management](https://www.binance.com/en/my/settings/api-management)
- Set `BINANCE_API_KEY` and `BINANCE_SECRET_KEY`

### Upstox (Indian Stocks)
1. Sign up at [upstox.com/developer](https://upstox.com/developer)
2. Create an app, get sandbox credentials
3. Set `UPSTOX_API_KEY`, `UPSTOX_API_SECRET`, `UPSTOX_ACCESS_TOKEN`

### Twelve Data (Forex, Commodities, Fallback)
1. Sign up at [twelvedata.com](https://twelvedata.com) (800 req/day free)
2. Copy your API key → `TWELVE_DATA_API_KEY`

### Gemini AI (AI Analyst)
1. Sign up at [aistudio.google.com](https://aistudio.google.com) (free tier)
2. Create an API key → `GEMINI_API_KEY`

---

## Full Docker Deployment
```bash
# Copy and fill all env files first, then:
docker-compose up --build
```
All services (Postgres, Redis, API, Web) will start with health checks.

---

## Financial Correctness

All monetary calculations use **decimal.js** — never native JavaScript floats. Key guarantees:

- `0.1 + 0.2 === 0.3` (no floating-point drift)
- Avg entry price uses weighted average on each fill
- Realized P&L calculated on FIFO basis per fill
- All DB amounts stored as `Decimal` (PostgreSQL `NUMERIC`)
- Ledger entries are immutable (no UPDATE, append-only)
- Orders use Prisma transactions for atomic fill + ledger update

---

## WebSocket Events

Connect to `ws://localhost:3001` (Socket.io) with:
```js
const socket = io('http://localhost:3001', {
  auth: { token: 'your_jwt_token' }
});

// Subscribe to live quotes
socket.emit('subscribe_quotes', ['AAPL', 'BTC/USDT']);

// Listen for price updates
socket.on('quote_update', ({ symbol, data }) => { ... });

// Subscribe to portfolio updates
socket.emit('subscribe_portfolio', 'account_id');
socket.on('portfolio_update', ({ positions, account }) => { ... });

// Order fills
socket.on('order_update', ({ orderId, data }) => { ... });

// Price alerts
socket.on('alert_triggered', ({ symbol, message }) => { ... });
```

---

## AI Analyst Tools

The Gemini agent has these function-calling tools:

| Tool | Description |
|------|-------------|
| `get_portfolio` | Fetches user's positions, cash, unrealized P&L |
| `get_live_quote` | Real-time price for any symbol |
| `get_technical_indicators` | RSI, MACD, EMA, Bollinger Bands |
| `get_ticker_news` | Recent headlines + sentiment |
| `get_historical_performance` | User's equity curve and returns |
| `get_market_movers` | Top gainers/losers per market |
| `search_symbols` | Symbol lookup across all asset classes |

The agent **never fabricates numbers** — all market data flows through tool calls.

---

## Disclaimer

> **This platform is for educational and simulated trading purposes only. All capital is virtual. Nothing on this platform constitutes financial advice. Past simulated performance does not predict future real results.**
