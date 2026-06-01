import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import Decimal from 'decimal.js';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MarketDataService } from '../market-data/market-data.service';

@Injectable()
export class PortfolioService {
  private readonly logger = new Logger(PortfolioService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private marketData: MarketDataService,
  ) {}

  async getPositions(userId: string, accountId: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true, cashBalance: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const positions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
      orderBy: { openedAt: 'desc' },
    });

    const enriched = await Promise.all(
      positions.map(async (pos) => {
        let currentPrice = 0;
        let dayChange = 0;
        let dayChangePercent = 0;

        try {
          const quote = await this.redis.getJson<any>(`quote:${pos.symbol}`);
          if (quote) {
            currentPrice = parseFloat(quote.last || quote.close || '0');
            dayChange = parseFloat(quote.change || '0');
            dayChangePercent = parseFloat(quote.changePercent || '0');
          } else {
            // Fetch from provider if not cached
            const liveQuote = await this.marketData.getQuote(pos.symbol, pos.assetClass);
            currentPrice = parseFloat(liveQuote.last || liveQuote.close || '0');
            dayChange = parseFloat(liveQuote.change || '0');
            dayChangePercent = parseFloat(liveQuote.changePercent || '0');
          }
        } catch {
          // Use avg entry as fallback
          currentPrice = parseFloat(pos.avgEntryPrice.toString());
        }

        const qty = new Decimal(pos.qty.toString());
        const avgEntry = new Decimal(pos.avgEntryPrice.toString());
        const currentPriceDec = new Decimal(currentPrice);
        const marketValue = qty.times(currentPriceDec);
        const costBasis = qty.times(avgEntry);
        const unrealizedPnl = marketValue.minus(costBasis);
        const unrealizedPnlPercent = costBasis.gt(0)
          ? unrealizedPnl.div(costBasis).times(100)
          : new Decimal(0);
        const dayPnl = qty.times(new Decimal(dayChange));

        return {
          ...pos,
          currentPrice,
          marketValue: marketValue.toDecimalPlaces(4).toString(),
          costBasis: costBasis.toDecimalPlaces(4).toString(),
          unrealizedPnl: unrealizedPnl.toDecimalPlaces(4).toString(),
          unrealizedPnlPercent: unrealizedPnlPercent.toDecimalPlaces(2).toString(),
          dayPnl: dayPnl.toDecimalPlaces(4).toString(),
          dayChangePercent,
        };
      }),
    );

    return {
      positions: enriched,
      cashBalance: account.cashBalance,
    };
  }

  async getStats(userId: string, accountId: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true, startingBalance: true, cashBalance: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    // All filled orders
    const filledOrders = await this.prisma.order.findMany({
      where: { accountId, status: 'FILLED' },
      orderBy: { filledAt: 'asc' },
    });

    // Closed positions (for win rate)
    const closedPositions = await this.prisma.position.findMany({
      where: { accountId, isOpen: false },
    });

    // Calculate win rate from closed positions
    const closedTrades = closedPositions.filter((p) => p.closedAt !== null);
    // For simplified win rate: compare fills
    const sellFills = filledOrders.filter((o) => o.side === 'SELL' && o.avgFillPrice);
    let wins = 0;
    let totalTrades = sellFills.length;

    for (const sell of sellFills) {
      // Find corresponding buy orders for this symbol
      const buyOrders = filledOrders.filter(
        (o) =>
          o.symbol === sell.symbol &&
          o.side === 'BUY' &&
          o.filledAt &&
          sell.filledAt &&
          o.filledAt < sell.filledAt,
      );
      if (buyOrders.length > 0) {
        const avgBuyPrice =
          buyOrders.reduce((sum, o) => sum + parseFloat(o.avgFillPrice?.toString() || '0'), 0) /
          buyOrders.length;
        const sellPrice = parseFloat(sell.avgFillPrice?.toString() || '0');
        if (sellPrice > avgBuyPrice) wins++;
      }
    }

    const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;

    // Snapshots for Sharpe and drawdown
    const snapshots = await this.prisma.portfolioSnapshot.findMany({
      where: { accountId },
      orderBy: { snapshotDate: 'asc' },
    });

    let sharpeRatio = 0;
    let maxDrawdown = 0;
    let maxDrawdownPercent = 0;

    if (snapshots.length > 1) {
      const dailyReturns: number[] = [];
      let peakValue = 0;

      for (let i = 1; i < snapshots.length; i++) {
        const prev = parseFloat(snapshots[i - 1].totalValue.toString());
        const curr = parseFloat(snapshots[i].totalValue.toString());
        if (prev > 0) {
          const ret = (curr - prev) / prev;
          dailyReturns.push(ret);
        }

        if (curr > peakValue) peakValue = curr;
        const dd = peakValue - curr;
        if (dd > maxDrawdown) {
          maxDrawdown = dd;
          maxDrawdownPercent = peakValue > 0 ? (dd / peakValue) * 100 : 0;
        }
      }

      if (dailyReturns.length > 1) {
        const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
        const variance =
          dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) /
          (dailyReturns.length - 1);
        const stdDev = Math.sqrt(variance);
        sharpeRatio = stdDev > 0 ? ((avgReturn * 252) / (stdDev * Math.sqrt(252))) : 0;
      }
    }

    const startingBalance = parseFloat(account.startingBalance.toString());
    const currentCash = parseFloat(account.cashBalance.toString());

    // Get current invested value
    const openPositions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
    });
    let investedValue = 0;
    for (const pos of openPositions) {
      try {
        const quote = await this.redis.getJson<any>(`quote:${pos.symbol}`);
        const price = quote ? parseFloat(quote.last || '0') : parseFloat(pos.avgEntryPrice.toString());
        investedValue += parseFloat(pos.qty.toString()) * price;
      } catch {
        investedValue += parseFloat(pos.qty.toString()) * parseFloat(pos.avgEntryPrice.toString());
      }
    }

    const totalValue = currentCash + investedValue;
    const totalReturn = totalValue - startingBalance;
    const totalReturnPercent = startingBalance > 0 ? (totalReturn / startingBalance) * 100 : 0;

    return {
      startingBalance,
      currentValue: totalValue,
      totalReturn,
      totalReturnPercent: totalReturnPercent.toFixed(2),
      winRate: winRate.toFixed(1),
      totalTrades,
      wins,
      losses: totalTrades - wins,
      sharpeRatio: sharpeRatio.toFixed(2),
      maxDrawdown: maxDrawdown.toFixed(2),
      maxDrawdownPercent: maxDrawdownPercent.toFixed(2),
      openPositions: openPositions.length,
      totalOrders: filledOrders.length,
    };
  }

  async getPerformance(userId: string, accountId: string, range: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true, startingBalance: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const rangeMap: Record<string, number> = {
      '1D': 1,
      '1W': 7,
      '1M': 30,
      '3M': 90,
      '1Y': 365,
      ALL: 36500,
    };
    const days = rangeMap[range] || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const snapshots = await this.prisma.portfolioSnapshot.findMany({
      where: {
        accountId,
        snapshotDate: { gte: since },
      },
      orderBy: { snapshotDate: 'asc' },
    });

    return snapshots.map((s) => ({
      date: s.snapshotDate,
      totalValue: parseFloat(s.totalValue.toString()),
      cashBalance: parseFloat(s.cashBalance.toString()),
      investedValue: parseFloat(s.investedValue.toString()),
      dailyPnl: parseFloat(s.dailyPnl.toString()),
      cumulativePnl: parseFloat(s.cumulativePnl.toString()),
    }));
  }

  async getAllocation(userId: string, accountId: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true, cashBalance: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const positions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
    });

    const allocationByClass: Record<string, number> = {};
    let totalInvested = 0;

    for (const pos of positions) {
      let price = parseFloat(pos.avgEntryPrice.toString());
      try {
        const quote = await this.redis.getJson<any>(`quote:${pos.symbol}`);
        if (quote) price = parseFloat(quote.last || quote.close || price.toString());
      } catch {}

      const value = parseFloat(pos.qty.toString()) * price;
      totalInvested += value;
      allocationByClass[pos.assetClass] = (allocationByClass[pos.assetClass] || 0) + value;
    }

    const cashBalance = parseFloat(account.cashBalance.toString());
    const totalValue = totalInvested + cashBalance;

    const allocation = Object.entries(allocationByClass).map(([assetClass, value]) => ({
      assetClass,
      value: value.toFixed(2),
      percent: totalValue > 0 ? ((value / totalValue) * 100).toFixed(2) : '0',
    }));

    allocation.push({
      assetClass: 'CASH',
      value: cashBalance.toFixed(2),
      percent: totalValue > 0 ? ((cashBalance / totalValue) * 100).toFixed(2) : '100',
    });

    const bySymbol = await Promise.all(
      positions.map(async (pos) => {
        let price = parseFloat(pos.avgEntryPrice.toString());
        try {
          const quote = await this.redis.getJson<any>(`quote:${pos.symbol}`);
          if (quote) price = parseFloat(quote.last || quote.close || price.toString());
        } catch {}
        const value = parseFloat(pos.qty.toString()) * price;
        return {
          symbol: pos.symbol,
          assetClass: pos.assetClass,
          value: value.toFixed(2),
          percent: totalValue > 0 ? ((value / totalValue) * 100).toFixed(2) : '0',
        };
      }),
    );

    return {
      totalValue: totalValue.toFixed(2),
      byAssetClass: allocation,
      bySymbol,
    };
  }

  @Cron('*/15 * * * *') // Every 15 minutes
  async snapshotAllPortfolios() {
    this.logger.log('Taking portfolio snapshots...');
    try {
      const accounts = await this.prisma.virtualAccount.findMany({
        select: { id: true, cashBalance: true, startingBalance: true },
      });

      for (const account of accounts) {
        await this.snapshotPortfolio(account.id, account.cashBalance, account.startingBalance);
      }
    } catch (err) {
      this.logger.error(`Portfolio snapshot failed: ${err.message}`);
    }
  }

  async snapshotPortfolio(accountId: string, cashBalance: any, startingBalance: any) {
    const positions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
    });

    let investedValue = 0;
    for (const pos of positions) {
      let price = parseFloat(pos.avgEntryPrice.toString());
      try {
        const quote = await this.redis.getJson<any>(`quote:${pos.symbol}`);
        if (quote) price = parseFloat(quote.last || quote.close || price.toString());
      } catch {}
      investedValue += parseFloat(pos.qty.toString()) * price;
    }

    const cashVal = parseFloat(cashBalance.toString());
    const totalValue = cashVal + investedValue;
    const startVal = parseFloat(startingBalance.toString());

    // Get previous snapshot for daily P&L
    const lastSnapshot = await this.prisma.portfolioSnapshot.findFirst({
      where: { accountId },
      orderBy: { snapshotDate: 'desc' },
    });

    const prevValue = lastSnapshot ? parseFloat(lastSnapshot.totalValue.toString()) : startVal;
    const dailyPnl = totalValue - prevValue;
    const cumulativePnl = totalValue - startVal;

    await this.prisma.portfolioSnapshot.create({
      data: {
        accountId,
        totalValue,
        cashBalance: cashVal,
        investedValue,
        dailyPnl,
        cumulativePnl,
      },
    });
  }
}
