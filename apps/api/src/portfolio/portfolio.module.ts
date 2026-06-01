import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PortfolioController } from './portfolio.controller';
import { PortfolioService } from './portfolio.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MarketDataModule } from '../market-data/market-data.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [MarketDataModule, AuthModule],
  controllers: [PortfolioController],
  providers: [PortfolioService, PrismaService, RedisService, JwtAuthGuard, Reflector],
  exports: [PortfolioService],
})
export class PortfolioModule {}
