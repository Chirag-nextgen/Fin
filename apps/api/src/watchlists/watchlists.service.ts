import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class WatchlistsService {
  constructor(private prisma: PrismaService) {}

  async listWatchlists(userId: string) {
    return this.prisma.watchlist.findMany({
      where: { userId },
      include: {
        items: { orderBy: { addedAt: 'asc' } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createWatchlist(userId: string, dto: { name: string }) {
    return this.prisma.watchlist.create({
      data: {
        userId,
        name: dto.name,
      },
      include: { items: true },
    });
  }

  async updateWatchlist(watchlistId: string, userId: string, dto: { name: string }) {
    const watchlist = await this.prisma.watchlist.findUnique({
      where: { id: watchlistId },
    });
    if (!watchlist) throw new NotFoundException('Watchlist not found');
    if (watchlist.userId !== userId) throw new ForbiddenException('Access denied');

    return this.prisma.watchlist.update({
      where: { id: watchlistId },
      data: { name: dto.name },
      include: { items: true },
    });
  }

  async deleteWatchlist(watchlistId: string, userId: string) {
    const watchlist = await this.prisma.watchlist.findUnique({
      where: { id: watchlistId },
    });
    if (!watchlist) throw new NotFoundException('Watchlist not found');
    if (watchlist.userId !== userId) throw new ForbiddenException('Access denied');

    await this.prisma.watchlist.delete({ where: { id: watchlistId } });
    return { message: 'Watchlist deleted' };
  }

  async addItem(
    watchlistId: string,
    userId: string,
    dto: { symbol: string; assetClass: string; exchange?: string },
  ) {
    const watchlist = await this.prisma.watchlist.findUnique({
      where: { id: watchlistId },
    });
    if (!watchlist) throw new NotFoundException('Watchlist not found');
    if (watchlist.userId !== userId) throw new ForbiddenException('Access denied');

    const existing = await this.prisma.watchlistItem.findFirst({
      where: { watchlistId, symbol: dto.symbol },
    });
    if (existing) throw new ConflictException(`${dto.symbol} is already in this watchlist`);

    return this.prisma.watchlistItem.create({
      data: {
        watchlistId,
        symbol: dto.symbol,
        assetClass: dto.assetClass,
        exchange: dto.exchange,
      },
    });
  }

  async removeItem(watchlistId: string, itemId: string, userId: string) {
    const watchlist = await this.prisma.watchlist.findUnique({
      where: { id: watchlistId },
    });
    if (!watchlist) throw new NotFoundException('Watchlist not found');
    if (watchlist.userId !== userId) throw new ForbiddenException('Access denied');

    const item = await this.prisma.watchlistItem.findUnique({
      where: { id: itemId },
    });
    if (!item || item.watchlistId !== watchlistId) {
      throw new NotFoundException('Item not found in this watchlist');
    }

    await this.prisma.watchlistItem.delete({ where: { id: itemId } });
    return { message: 'Item removed from watchlist' };
  }
}
