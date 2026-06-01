import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';

@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async listAccounts(userId: string) {
    const accounts = await this.prisma.virtualAccount.findMany({
      where: { userId },
      include: {
        _count: {
          select: { positions: { where: { isOpen: true } }, orders: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const accountsWithTotals = await Promise.all(
      accounts.map(async (account) => {
        const totalValue = await this.computeTotalValue(account.id, account.cashBalance);
        return { ...account, totalValue };
      }),
    );

    return accountsWithTotals;
  }

  async getAccount(accountId: string, userId: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      include: {
        positions: { where: { isOpen: true } },
        _count: {
          select: { orders: true, positions: { where: { isOpen: true } } },
        },
      },
    });

    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const totalValue = await this.computeTotalValue(account.id, account.cashBalance);
    const investedValue = await this.computeInvestedValue(account.id);
    const pnl = new Decimal(totalValue).minus(account.startingBalance);
    const pnlPercent = pnl.div(account.startingBalance).times(100);

    return {
      ...account,
      totalValue: totalValue.toString(),
      investedValue: investedValue.toString(),
      pnl: pnl.toString(),
      pnlPercent: pnlPercent.toDecimalPlaces(2).toString(),
    };
  }

  async createAccount(
    userId: string,
    dto: { name: string; currency?: string; startingBalance: number },
  ) {
    if (dto.startingBalance < 100 || dto.startingBalance > 10_000_000) {
      throw new BadRequestException('Starting balance must be between $100 and $10,000,000');
    }

    return this.prisma.$transaction(async (tx) => {
      const account = await tx.virtualAccount.create({
        data: {
          userId,
          name: dto.name,
          currency: dto.currency || 'USD',
          cashBalance: dto.startingBalance,
          startingBalance: dto.startingBalance,
        },
      });

      await tx.ledgerEntry.create({
        data: {
          accountId: account.id,
          type: 'DEPOSIT',
          amount: dto.startingBalance,
          balance: dto.startingBalance,
          description: 'Initial deposit',
        },
      });

      return account;
    });
  }

  async resetAccount(accountId: string, userId: string) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
    });

    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    return this.prisma.$transaction(async (tx) => {
      // Cancel all open orders
      await tx.order.updateMany({
        where: { accountId, status: { in: ['OPEN', 'PENDING', 'PARTIALLY_FILLED'] } },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });

      // Close all positions
      await tx.position.updateMany({
        where: { accountId, isOpen: true },
        data: { isOpen: false, closedAt: new Date() },
      });

      // Delete ledger history
      await tx.ledgerEntry.deleteMany({ where: { accountId } });

      // Delete snapshots
      await tx.portfolioSnapshot.deleteMany({ where: { accountId } });

      // Reset cash balance
      const updatedAccount = await tx.virtualAccount.update({
        where: { id: accountId },
        data: { cashBalance: account.startingBalance },
      });

      // Create fresh deposit ledger entry
      await tx.ledgerEntry.create({
        data: {
          accountId,
          type: 'DEPOSIT',
          amount: account.startingBalance,
          balance: account.startingBalance,
          description: 'Account reset - initial deposit',
        },
      });

      return updatedAccount;
    });
  }

  async getLedger(accountId: string, userId: string, page = 1, pageSize = 20) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true },
    });

    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const skip = (page - 1) * pageSize;
    const [entries, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where: { accountId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.ledgerEntry.count({ where: { accountId } }),
    ]);

    return {
      entries,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getSnapshots(accountId: string, userId: string, limit = 90) {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true },
    });

    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    return this.prisma.portfolioSnapshot.findMany({
      where: { accountId },
      orderBy: { snapshotDate: 'asc' },
      take: limit,
    });
  }

  async computeTotalValue(accountId: string, cashBalance: any): Promise<Decimal> {
    const positions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
      select: { symbol: true, qty: true },
    });

    let investedValue = new Decimal(0);

    for (const position of positions) {
      const cachedQuote = await this.redis.getJson<any>(`quote:${position.symbol}`);
      const price = cachedQuote?.price || cachedQuote?.close || position.qty; // fallback
      if (price && typeof price === 'number') {
        investedValue = investedValue.plus(new Decimal(position.qty.toString()).times(price));
      }
    }

    return new Decimal(cashBalance.toString()).plus(investedValue);
  }

  async computeInvestedValue(accountId: string): Promise<Decimal> {
    const positions = await this.prisma.position.findMany({
      where: { accountId, isOpen: true },
      select: { qty: true, avgEntryPrice: true },
    });

    return positions.reduce((sum, pos) => {
      return sum.plus(
        new Decimal(pos.qty.toString()).times(pos.avgEntryPrice.toString()),
      );
    }, new Decimal(0));
  }

  async verifyOwnership(accountId: string, userId: string): Promise<void> {
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: accountId },
      select: { userId: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');
  }
}
