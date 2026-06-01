import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WatchlistsController } from './watchlists.controller';
import { WatchlistsService } from './watchlists.service';
import { PrismaService } from '../common/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [AuthModule],
  controllers: [WatchlistsController],
  providers: [WatchlistsService, PrismaService, JwtAuthGuard, Reflector],
  exports: [WatchlistsService],
})
export class WatchlistsModule {}
