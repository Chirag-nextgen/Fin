import {
  Controller, Get, Post, Delete, Body, Param, Query, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';

@ApiTags('orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Submit a new paper trading order' })
  createOrder(@Body() dto: CreateOrderDto, @CurrentUser() user: any) {
    return this.orders.submitOrder(dto, user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List orders with optional filters' })
  getOrders(
    @CurrentUser() user: any,
    @Query('accountId') accountId?: string,
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('pageSize') pageSize: number = 20,
  ) {
    return this.orders.getOrders(user.id, { accountId, status, page: +page, pageSize: +pageSize });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order by ID' })
  getOrder(@Param('id') id: string, @CurrentUser() user: any) {
    return this.orders.getOrder(id, user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an open order' })
  cancelOrder(@Param('id') id: string, @CurrentUser() user: any) {
    return this.orders.cancelOrder(id, user.id);
  }
}
