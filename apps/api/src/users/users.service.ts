import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        mfaEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: { name?: string; avatarUrl?: string }) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        mfaEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return user;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) throw new UnauthorizedException('Current password is incorrect');

    if (currentPassword === newPassword) {
      throw new BadRequestException('New password must be different from current password');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Password changed successfully' };
  }

  async getStats(userId: string) {
    const accounts = await this.prisma.virtualAccount.findMany({
      where: { userId },
      select: { id: true },
    });

    const accountIds = accounts.map((a) => a.id);

    const [totalOrders, filledOrders, openPositions] = await Promise.all([
      this.prisma.order.count({ where: { accountId: { in: accountIds } } }),
      this.prisma.order.count({
        where: { accountId: { in: accountIds }, status: 'FILLED' },
      }),
      this.prisma.position.count({
        where: { accountId: { in: accountIds }, isOpen: true },
      }),
    ]);

    // Calculate win rate from closed positions
    const closedOrders = await this.prisma.order.findMany({
      where: {
        accountId: { in: accountIds },
        status: 'FILLED',
        side: { in: ['SELL', 'SELL_SHORT'] },
      },
      select: { id: true, avgFillPrice: true, symbol: true, accountId: true, filledAt: true },
      take: 1000,
      orderBy: { filledAt: 'desc' },
    });

    const totalAccountValue = await this.prisma.virtualAccount.aggregate({
      where: { userId },
      _sum: { cashBalance: true },
    });

    const totalStartingBalance = await this.prisma.virtualAccount.aggregate({
      where: { userId },
      _sum: { startingBalance: true },
    });

    return {
      totalOrders,
      filledOrders,
      openPositions,
      accountsCount: accounts.length,
      totalCashBalance: totalAccountValue._sum.cashBalance || 0,
      totalStartingBalance: totalStartingBalance._sum.startingBalance || 0,
    };
  }
}
