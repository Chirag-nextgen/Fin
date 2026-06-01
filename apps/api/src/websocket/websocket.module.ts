import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WebsocketGateway } from './websocket.gateway';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Module({
  imports: [AuthModule],
  providers: [WebsocketGateway, JwtAuthGuard, Reflector],
  exports: [WebsocketGateway],
})
export class WebsocketModule {}
