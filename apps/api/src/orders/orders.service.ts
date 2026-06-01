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
import { MarketDataService } from '../market-data/market-data.service';
import { CreateOrderDto, OrderType, OrderSide } from './dto/create-order.dto';

// Slippage constants
const SLIPPAGE_BPS = 5; // 0.05% slippage on market orders

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private marketData: MarketDataService,
  ) {}

  async submitOrder(dto: CreateOrderDto, userId: string) {
    // Verify account ownership
    const account = await this.prisma.virtualAccount.findUnique({
      where: { id: dto.accountId },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException('Access denied');

    const qty = new Decimal(dto.qty);
    if (qty.lte(0)) throw new BadRequestException('Quantity must be positive');

    // Fetch current price
    let currentPrice: Decimal;
    try {
      const quote = await this.marketData.getQuote(dto.symbol, dto.assetClass);
      currentPrice = new Decimal(quote.last || quote.close || '0');
    } catch {
      throw new BadRequestException(`Unable to fetch price for ${dto.symbol}`);
    }

    if (currentPrice.lte(0)) {
      throw new BadRequestException(`Invalid price for ${dto.symbol}`);
    }

    // Validate limit/stop prices
    const limitPrice = dto.limitPrice ? new Decimal(dto.limitPrice) : null;
    const stopPrice = dto.stopPrice ? new Decimal(dto.stopPrice) : null;

    if (dto.type === OrderType.LIMIT && !limitPrice) {
      throw new BadRequestException('Limit price required for LIMIT orders');
    }
    if (dto.type === OrderType.STOP && !stopPrice) {
      throw new BadRequestException('Stop price required for STOP orders');
    }

    // Check buying power for BUY orders
    if (dto.side === OrderSide.BUY || dto.side === OrderSide.BUY_TO_COVER) {
      const estimatedCost = qty.times(
        limitPrice || currentPrice,
      );
      const cashBalance = new Decimal(account.cashBalance.toString());
      if (estimatedCost.gt(cashBalance)) {
        throw new BadRequestException(
          `Insufficient buying power. Required: ${estimatedCost.toFixed(2)}, Available: ${cashBalance.toFixed(2)}`,
        );
      }
    }

    // Check SELL - must have position
    if (dto.side === OrderSide.SELL) {
      const position = await this.prisma.position.findFirst({
        where: { accountId: dto.accountId, symbol: dto.symbol, isOpen: true, side: 'LONG' },
      });
      if (!position) throw new BadRequestException(`No open position in ${dto.symbol}`);
      const posQty = new Decimal(position.qty.toString());
      if (qty.gt(posQty)) {
        throw new BadRequestException(
          `Cannot sell ${qty} shares, only ${posQty} held`,
        );
      }
    }

    // Create order
    const order = await this.prisma.order.create({
      data: {
        accountId: dto.accountId,
        symbol: dto.symbol,
        assetClass: dto.assetClass,
        exchange: dto.exchange || this.inferExchange(dto.assetClass),
        side: dto.side,
        type: dto.type,
        status: 'PENDING',
        timeInForce: dto.timeInForce || 'GTC',
        qty,
        filledQty: 0,
        limitPrice,
        stopPrice,
        currency: dto.currency || 'USD',
        clientOrderId: dto.clientOrderId,
        notes: dto.notes,
        submittedAt: new Date(),
      },
      include: { fills: true },
    });

    // Attempt immediate fill
    const filled = await this.attemptFill(order, currentPrice);
    return filled;
  }

  private async attemptFill(order: any, currentPrice: Decimal) {
    const qty = new Decimal(order.qty.toString());
    const isBuy = order.side === OrderSide.BUY || order.side === OrderSide.BUY_TO_COVER;

    let fillPrice: Decimal | null = null;

    if (order.type === OrderType.MARKET) {
      // Apply slippage
      const slippage = currentPrice.times(SLIPPAGE_BPS).div(10000);
      fillPrice = isBuy ? currentPrice.plus(slippage) : currentPrice.minus(slippage);
    } else if (order.type === OrderType.LIMIT) {
      const limitPrice = new Decimal(order.limitPrice.toString());
      if (isBuy && currentPrice.lte(limitPrice)) {
        fillPrice = Decimal.min(limitPrice, currentPrice);
      } else if (!isBuy && currentPrice.gte(limitPrice)) {
        fillPrice = Decimal.max(limitPrice, currentPrice);
      }
    } else if (order.type === OrderType.STOP) {
      const stopPrice = new Decimal(order.stopPrice.toString());
      if (isBuy && currentPrice.gte(stopPrice)) {
        fillPrice = currentPrice;
      } else if (!isBuy && currentPrice.lte(stopPrice)) {
        fillPrice = currentPrice;
      }
    } else if (order.type === OrderType.STOP_LIMIT) {
      const stopPrice = new Decimal(order.stopPrice.toString());
      const limitPrice = new Decimal(order.limitPrice.toString());
      if (isBuy && currentPrice.gte(stopPrice) && currentPrice.lte(limitPrice)) {
        fillPrice = limitPrice;
      } else if (!isBuy && currentPrice.lte(stopPrice) && currentPrice.gte(limitPrice)) {
        fillPrice = limitPrice;
      }
    }

    if (!fillPrice) {
      // Queue as OPEN
      return this.prisma.order.update({
        where: { id: order.id },
        data: { status: 'OPEN' },
        include: { fills: true },
      });
    }

    return this.createFill(order, qty, fillPrice);
  }

  async createFill(order: any, fillQty: Decimal, fillPrice: Decimal) {
    const commission = new Decimal(0); // Paper trading: no commissions by default

    return this.prisma.$transaction(async (tx) => {
      // Create fill record
      await tx.orderFill.create({
        data: {
          orderId: order.id,
          qty: fillQty,
          price: fillPrice,
          commission,
          filledAt: new Date(),
        },
      });

      const newFilledQty = new Decimal(order.filledQty.toString()).plus(fillQty);
      const totalQty = new Decimal(order.qty.toString());
      const isFullFill = newFilledQty.gte(totalQty);

      // Calculate weighted average fill price
      const prevFilledQty = new Decimal(order.filledQty.toString());
      const prevAvgPrice = order.avgFillPrice ? new Decimal(order.avgFillPrice.toString()) : fillPrice;
      const newAvgPrice = prevFilledQty.eq(0)
        ? fillPrice
        : prevFilledQty
            .times(prevAvgPrice)
            .plus(fillQty.times(fillPrice))
            .div(newFilledQty);

      // Update order
      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: isFullFill ? 'FILLED' : 'PARTIALLY_FILLED',
          filledQty: newFilledQty,
          avgFillPrice: newAvgPrice,
          commission: new Decimal(order.commission.toString()).plus(commission),
          filledAt: isFullFill ? new Date() : order.filledAt,
        },
        include: { fills: true },
      });

      // Update position
      await this.updatePosition(
        tx,
        order.accountId,
        order.symbol,
        order.assetClass,
        order.exchange,
        order.side,
        fillQty,
        fillPrice,
      );

      // Update cash balance
      const account = await tx.virtualAccount.findUnique({ where: { id: order.accountId } });
      const cashBalance = new Decimal(account.cashBalance.toString());
      const isBuy = order.side === OrderSide.BUY || order.side === OrderSide.BUY_TO_COVER;
      const tradeValue = fillQty.times(fillPrice);
      const newCash = isBuy
        ? cashBalance.minus(tradeValue).minus(commission)
        : cashBalance.plus(tradeValue).minus(commission);

      await tx.virtualAccount.update({
        where: { id: order.accountId },
        data: { cashBalance: newCash },
      });

      // Create ledger entry
      await tx.ledgerEntry.create({
        data: {
          accountId: order.accountId,
          type: 'ORDER_FILL',
          amount: isBuy ? tradeValue.negated() : tradeValue,
          balance: newCash,
          orderId: order.id,
          description: `${order.side} ${fillQty.toFixed(8)} ${order.symbol} @ ${fillPrice.toFixed(4)}`,
        },
      });

      // Commission ledger entry if applicable
      if (commission.gt(0)) {
        await tx.ledgerEntry.create({
          data: {
            accountId: order.accountId,
            type: 'COMMISSION',
            amount: commission.negated(),
            balance: newCash,
            orderId: order.id,
            description: `Commission for ${order.symbol} order`,
          },
        });
      }

      return updatedOrder;
    });
  }

  private async updatePosition(
    tx: any,
    accountId: string,
    symbol: string,
    assetClass: string,
    exchange: string,
    side: string,
    qty: Decimal,
    price: Decimal,
  ) {
    const isBuy = side === OrderSide.BUY || side === OrderSide.BUY_TO_COVER;
    const positionSide = isBuy ? 'LONG' : 'SHORT';

    const existing = await tx.position.findFirst({
      where: { accountId, symbol, isOpen: true, side: positionSide },
    });

    if (isBuy) {
      if (existing) {
        // Increase position - weighted average entry price
        const existingQty = new Decimal(existing.qty.toString());
        const existingPrice = new Decimal(existing.avgEntryPrice.toString());
        const newQty = existingQty.plus(qty);
        const newAvgPrice = existingQty
          .times(existingPrice)
          .plus(qty.times(price))
          .div(newQty);

        await tx.position.update({
          where: { id: existing.id },
          data: { qty: newQty, avgEntryPrice: newAvgPrice },
        });
      } else {
        // Open new long position
        await tx.position.create({
          data: {
            accountId,
            symbol,
            assetClass,
            exchange,
            side: positionSide,
            qty,
            avgEntryPrice: price,
            currency: 'USD',
          },
        });
      }
    } else {
      // SELL - reduce or close long position
      const longPosition = await tx.position.findFirst({
        where: { accountId, symbol, isOpen: true, side: 'LONG' },
      });

      if (longPosition) {
        const existingQty = new Decimal(longPosition.qty.toString());
        const newQty = existingQty.minus(qty);

        if (newQty.lte(0)) {
          // Close position
          await tx.position.update({
            where: { id: longPosition.id },
            data: {
              qty: 0,
              isOpen: false,
              closedAt: new Date(),
            },
          });
        } else {
          // Partial close
          await tx.position.update({
            where: { id: longPosition.id },
            data: { qty: newQty },
          });
        }
      }
    }
  }

  async getOrders(
    userId: string,
    filters: { accountId?: string; status?: string; page?: number; pageSize?: number },
  ) {
    const { accountId, status, page = 1, pageSize = 20 } = filters;

    // Get user's accounts
    const accounts = await this.prisma.virtualAccount.findMany({
      where: {
        userId,
        ...(accountId && { id: accountId }),
      },
      select: { id: true },
    });

    const accountIds = accounts.map((a) => a.id);

    const where: any = {
      accountId: { in: accountIds },
      ...(status && { status }),
    };

    const skip = (page - 1) * pageSize;
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { fills: true },
        orderBy: { submittedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      orders,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { fills: true, account: { select: { userId: true } } },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (order.account.userId !== userId) throw new ForbiddenException('Access denied');

    return order;
  }

  async cancelOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { account: { select: { userId: true } } },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (order.account.userId !== userId) throw new ForbiddenException('Access denied');

    if (!['PENDING', 'OPEN', 'PARTIALLY_FILLED'].includes(order.status)) {
      throw new BadRequestException(`Cannot cancel order with status ${order.status}`);
    }

    return this.prisma.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      include: { fills: true },
    });
  }

  async checkPendingOrders(symbol: string, currentPrice: number) {
    const price = new Decimal(currentPrice);

    const pendingOrders = await this.prisma.order.findMany({
      where: {
        symbol,
        status: { in: ['OPEN', 'PARTIALLY_FILLED'] },
      },
    });

    for (const order of pendingOrders) {
      try {
        const isBuy = order.side === OrderSide.BUY || order.side === OrderSide.BUY_TO_COVER;
        let shouldFill = false;
        let fillPrice = price;

        if (order.type === OrderType.LIMIT && order.limitPrice) {
          const limitPrice = new Decimal(order.limitPrice.toString());
          if (isBuy && price.lte(limitPrice)) {
            shouldFill = true;
            fillPrice = Decimal.min(limitPrice, price);
          } else if (!isBuy && price.gte(limitPrice)) {
            shouldFill = true;
            fillPrice = Decimal.max(limitPrice, price);
          }
        } else if (order.type === OrderType.STOP && order.stopPrice) {
          const stopPrice = new Decimal(order.stopPrice.toString());
          if (isBuy && price.gte(stopPrice)) {
            shouldFill = true;
            fillPrice = price;
          } else if (!isBuy && price.lte(stopPrice)) {
            shouldFill = true;
            fillPrice = price;
          }
        } else if (order.type === OrderType.STOP_LIMIT && order.stopPrice && order.limitPrice) {
          const stopPrice = new Decimal(order.stopPrice.toString());
          const limitPrice = new Decimal(order.limitPrice.toString());
          if (isBuy && price.gte(stopPrice) && price.lte(limitPrice)) {
            shouldFill = true;
            fillPrice = limitPrice;
          } else if (!isBuy && price.lte(stopPrice) && price.gte(limitPrice)) {
            shouldFill = true;
            fillPrice = limitPrice;
          }
        }

        if (shouldFill) {
          const remainingQty = new Decimal(order.qty.toString()).minus(
            new Decimal(order.filledQty.toString()),
          );
          await this.createFill(order, remainingQty, fillPrice);
          this.logger.log(`Filled pending order ${order.id} for ${symbol} @ ${fillPrice}`);
        }
      } catch (err) {
        this.logger.error(`Error checking pending order ${order.id}: ${err.message}`);
      }
    }
  }

  private inferExchange(assetClass: string): string {
    const map: Record<string, string> = {
      US_STOCK: 'NASDAQ',
      CRYPTO: 'BINANCE',
      INDIAN_STOCK: 'NSE',
      FOREX: 'FX',
      COMMODITY: 'COMMODITY',
    };
    return map[assetClass] || 'UNKNOWN';
  }
}
