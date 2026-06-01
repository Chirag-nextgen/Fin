import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AiAgentController } from './ai-agent.controller';
import { AiAgentService } from './ai-agent.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MarketDataModule } from '../market-data/market-data.module';
import { PortfolioModule } from '../portfolio/portfolio.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [MarketDataModule, PortfolioModule, AuthModule],
  controllers: [AiAgentController],
  providers: [AiAgentService, PrismaService, RedisService, JwtAuthGuard, Reflector],
  exports: [AiAgentService],
})
export class AiAgentModule {}
