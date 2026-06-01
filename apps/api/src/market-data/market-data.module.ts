import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MarketDataController } from './market-data.controller';
import { MarketDataService } from './market-data.service';
import { AlpacaProvider } from './providers/alpaca.provider';
import { BinanceProvider } from './providers/binance.provider';
import { UpstoxProvider } from './providers/upstox.provider';
import { TwelveDataProvider } from './providers/twelve-data.provider';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [AuthModule],
  controllers: [MarketDataController],
  providers: [
    MarketDataService,
    AlpacaProvider,
    BinanceProvider,
    UpstoxProvider,
    TwelveDataProvider,
    PrismaService,
    RedisService,
    JwtAuthGuard,
    Reflector,
  ],
  exports: [MarketDataService],
})
export class MarketDataModule {}
