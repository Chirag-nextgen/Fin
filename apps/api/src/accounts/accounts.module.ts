import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [AuthModule],
  controllers: [AccountsController],
  providers: [AccountsService, PrismaService, RedisService, JwtAuthGuard, Reflector],
  exports: [AccountsService],
})
export class AccountsModule {}
