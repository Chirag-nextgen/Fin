import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MarketDataModule } from '../market-data/market-data.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [MarketDataModule, AuthModule],
  controllers: [OrdersController],
  providers: [OrdersService, PrismaService, RedisService, JwtAuthGuard, Reflector],
  exports: [OrdersService],
})
export class OrdersModule {}
