import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, FunctionCallingMode } from '@google/generative-ai';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MarketDataService } from '../market-data/market-data.service';
import { PortfolioService } from '../portfolio/portfolio.service';
import Decimal from 'decimal.js';

const SYSTEM_PROMPT = `You are "Fin AI", a specialist market analyst and trading coach on the Fin paper trading platform.

You have real-time access to the user's portfolio and live market data through function calls. Use them — never invent or estimate numbers.

Your capabilities:
- Analyze stocks, crypto, forex, and commodities with technical and fundamental depth
- Interpret RSI, MACD, moving averages, and Bollinger Bands in plain English
- Review portfolio composition, diversification, and risk exposure
- Explain why positions moved (news, technicals, macro)
- Run "what if" scenarios: "what if I sold X and bought Y?"
- Suggest entry/exit levels based on technical setups
- Coach on risk management: position sizing, stop-loss placement, diversification

Communication style:
- Specific and data-driven, never vague
- Lead with the key insight, then explain
- Use markdown tables for comparisons, bullet points for lists
- Mention price levels with precision; use percentages for changes
- Adapt complexity to the user's apparent sophistication

Mandatory rules:
- ALWAYS use tool calls for any market data, portfolio data, or prices — never guess
- END EVERY RESPONSE with: "⚠️ This is simulated paper trading for educational purposes only. Not financial advice."
- If asked to predict prices, give range estimates based on technicals with appropriate uncertainty
- Never recommend leveraged products or high-risk strategies without strong risk caveats`;

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);
  private readonly genAI: GoogleGenerativeAI;

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private redis: RedisService,
    private marketData: MarketDataService,
    private portfolio: PortfolioService,
  ) {
    this.genAI = new GoogleGenerativeAI(config.get('GEMINI_API_KEY') || '');
  }

  private getTools() {
    return [
      {
        name: 'get_portfolio',
        description: 'Fetch the user\'s current portfolio: open positions, cash balance, unrealized P&L, and account summary',
        parameters: {
          type: 'object',
          properties: {
            accountId: { type: 'string', description: 'The virtual account ID' },
          },
          required: ['accountId'],
        },
      },
      {
        name: 'get_live_quote',
        description: 'Get real-time price, bid/ask, daily change, and volume for any symbol',
        parameters: {
          type: 'object',
          properties: {
            symbol: { type: 'string', description: 'Symbol e.g. AAPL, BTC/USDT, EUR/USD, RELIANCE.NS' },
            assetClass: { type: 'string', enum: ['US_STOCK', 'CRYPTO', 'INDIAN_STOCK', 'FOREX', 'COMMODITY'] },
          },
          required: ['symbol'],
        },
      },
      {
        name: 'get_technical_indicators',
        description: 'Get RSI, MACD, EMA (20/50/200), Bollinger Bands, and ATR for a symbol',
        parameters: {
          type: 'object',
          properties: {
            symbol: { type: 'string' },
            timeframe: { type: 'string', enum: ['1m', '5m', '15m', '1h', '4h', '1D', '1W'], description: 'Timeframe for indicators' },
          },
          required: ['symbol'],
        },
      },
      {
        name: 'get_ticker_news',
        description: 'Get recent news headlines and sentiment for a symbol',
        parameters: {
          type: 'object',
          properties: { symbol: { type: 'string' } },
          required: ['symbol'],
        },
      },
      {
        name: 'get_historical_performance',
        description: 'Get the user\'s portfolio equity curve and return metrics over a time range',
        parameters: {
          type: 'object',
          properties: {
            accountId: { type: 'string' },
            range: { type: 'string', enum: ['1D', '1W', '1M', '3M', '1Y', 'ALL'] },
          },
          required: ['accountId'],
        },
      },
      {
        name: 'get_market_movers',
        description: 'Get top gainers and losers for a market (US stocks, crypto, Indian stocks)',
        parameters: {
          type: 'object',
          properties: {
            market: { type: 'string', enum: ['US', 'CRYPTO', 'INDIAN'] },
          },
          required: ['market'],
        },
      },
      {
        name: 'search_symbols',
        description: 'Search for tradeable symbols by name or ticker',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            assetClass: { type: 'string', enum: ['US_STOCK', 'CRYPTO', 'INDIAN_STOCK', 'FOREX', 'COMMODITY', 'ALL'] },
          },
          required: ['query'],
        },
      },
    ];
  }

  private async executeTool(name: string, args: any, userId: string, accountId?: string): Promise<any> {
    try {
      switch (name) {
        case 'get_portfolio': {
          const acctId = args.accountId || accountId;
          if (!acctId) return { error: 'No account ID provided' };
          const positions = await this.portfolio.getPositions(userId, acctId);
          const account = await this.prisma.virtualAccount.findFirst({ where: { id: acctId, userId } });
          return { account, positions };
        }
        case 'get_live_quote': {
          const quote = await this.marketData.getQuote(args.symbol, args.assetClass);
          return quote;
        }
        case 'get_technical_indicators': {
          const indicators = await this.marketData.getTechnicalIndicators(
            args.symbol, args.timeframe || '1D',
          );
          return indicators;
        }
        case 'get_ticker_news': {
          const news = await this.marketData.getNews(args.symbol);
          return news.slice(0, 10);
        }
        case 'get_historical_performance': {
          const acctId = args.accountId || accountId;
          if (!acctId) return { error: 'No account ID provided' };
          return this.portfolio.getPerformance(userId, acctId, args.range || '1M');
        }
        case 'get_market_movers': {
          return this.marketData.getMovers(args.market);
        }
        case 'search_symbols': {
          return this.marketData.search(args.query, args.assetClass);
        }
        default:
          return { error: `Unknown tool: ${name}` };
      }
    } catch (err) {
      this.logger.error(`Tool ${name} failed: ${err.message}`);
      return { error: err.message };
    }
  }

  async streamChat(
    opts: { userId: string; sessionId?: string; message: string; accountId?: string; symbol?: string },
    onText: (chunk: string) => void,
    onToolCall: (name: string, args: any) => void,
    onToolResult: (name: string, result: any) => void,
  ) {
    const model = this.genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: SYSTEM_PROMPT + (opts.symbol ? `\n\nCurrent context: User is viewing ${opts.symbol}.` : ''),
    });

    // Get or create session
    let session = opts.sessionId
      ? await this.prisma.chatSession.findFirst({ where: { id: opts.sessionId, userId: opts.userId } })
      : null;

    if (!session) {
      session = await this.prisma.chatSession.create({
        data: {
          userId: opts.userId,
          context: { accountId: opts.accountId, symbol: opts.symbol },
        },
      });
    }

    // Load history
    const history = await this.prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });

    const chatHistory = history.map(m => ({
      role: m.role === 'USER' ? 'user' as const : 'model' as const,
      parts: [{ text: m.content }],
    }));

    // Save user message
    await this.prisma.chatMessage.create({
      data: { sessionId: session.id, role: 'USER', content: opts.message },
    });

    const chat = model.startChat({
      history: chatHistory,
      tools: [{ functionDeclarations: this.getTools() as any }],
    });

    let fullResponse = '';
    let iterCount = 0;
    const MAX_TOOL_ITERATIONS = 5;

    let currentMessage = opts.message;

    while (iterCount < MAX_TOOL_ITERATIONS) {
      iterCount++;

      try {
        const result = await chat.sendMessageStream(currentMessage);
        const response = await result.response;
        const toolCalls: any[] = [];

        // Stream text chunks
        for await (const chunk of result.stream) {
          const text = chunk.text();
          if (text) {
            onText(text);
            fullResponse += text;
          }
        }

        // Check for function calls
        const functionCalls = response.functionCalls();
        if (!functionCalls || functionCalls.length === 0) break;

        // Execute tools
        const toolResults = [];
        for (const fc of functionCalls) {
          onToolCall(fc.name, fc.args);
          const result = await this.executeTool(fc.name, fc.args, opts.userId, opts.accountId);
          onToolResult(fc.name, result);
          toolResults.push({
            functionResponse: { name: fc.name, response: result },
          });
          toolCalls.push({ name: fc.name, args: fc.args, result });
        }

        currentMessage = toolResults as any;
      } catch (err) {
        this.logger.error(`AI chat error: ${err.message}`);
        onText('\n\nSorry, I encountered an error. Please try again.');
        break;
      }
    }

    // Save assistant response
    if (fullResponse) {
      await this.prisma.chatMessage.create({
        data: { sessionId: session.id, role: 'ASSISTANT', content: fullResponse },
      });
    }

    return { sessionId: session.id };
  }

  async getSessions(userId: string) {
    return this.prisma.chatSession.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: { select: { messages: true } },
      },
    });
  }

  async getMessages(sessionId: string, userId: string) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } });
    if (!session) throw new ForbiddenException('Session not found');

    return this.prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async deleteSession(sessionId: string, userId: string) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } });
    if (!session) throw new ForbiddenException('Session not found');

    await this.prisma.chatSession.delete({ where: { id: sessionId } });
    return { message: 'Session deleted' };
  }
}
