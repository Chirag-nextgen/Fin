import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  // Injected lazily to avoid circular dependency
  private wsGateway: any;

  constructor(private prisma: PrismaService) {}

  setWsGateway(gateway: any) {
    this.wsGateway = gateway;
  }

  async createAlert(
    userId: string,
    dto: {
      symbol: string;
      condition: 'ABOVE' | 'BELOW' | 'PERCENT_CHANGE';
      targetPrice?: number;
      percentChange?: number;
    },
  ) {
    return this.prisma.priceAlert.create({
      data: {
        userId,
        symbol: dto.symbol,
        condition: dto.condition,
        targetPrice: dto.targetPrice,
        percentChange: dto.percentChange,
        isActive: true,
      },
    });
  }

  async listAlerts(userId: string) {
    return this.prisma.priceAlert.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteAlert(alertId: string, userId: string) {
    const alert = await this.prisma.priceAlert.findUnique({
      where: { id: alertId },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    if (alert.userId !== userId) throw new ForbiddenException('Access denied');

    await this.prisma.priceAlert.delete({ where: { id: alertId } });
    return { message: 'Alert deleted' };
  }

  async checkAlerts(symbol: string, currentPrice: number) {
    const activeAlerts = await this.prisma.priceAlert.findMany({
      where: { symbol, isActive: true },
    });

    for (const alert of activeAlerts) {
      let triggered = false;

      if (alert.condition === 'ABOVE' && alert.targetPrice) {
        triggered = currentPrice >= parseFloat(alert.targetPrice.toString());
      } else if (alert.condition === 'BELOW' && alert.targetPrice) {
        triggered = currentPrice <= parseFloat(alert.targetPrice.toString());
      } else if (alert.condition === 'PERCENT_CHANGE' && alert.percentChange) {
        // Would need a reference price - skip for now
      }

      if (triggered) {
        await this.prisma.priceAlert.update({
          where: { id: alert.id },
          data: { isActive: false, triggeredAt: new Date() },
        });

        if (this.wsGateway) {
          this.wsGateway.emitAlertTriggered(alert.userId, {
            ...alert,
            triggeredPrice: currentPrice,
            triggeredAt: new Date(),
          });
        }

        this.logger.log(
          `Alert triggered: ${alert.condition} ${symbol} @ ${currentPrice} (target: ${alert.targetPrice})`,
        );
      }
    }
  }
}
