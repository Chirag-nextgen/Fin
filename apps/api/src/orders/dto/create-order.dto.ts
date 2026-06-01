import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumberString,
  IsNotEmpty,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum OrderSide {
  BUY = 'BUY',
  SELL = 'SELL',
  SELL_SHORT = 'SELL_SHORT',
  BUY_TO_COVER = 'BUY_TO_COVER',
}

export enum OrderType {
  MARKET = 'MARKET',
  LIMIT = 'LIMIT',
  STOP = 'STOP',
  STOP_LIMIT = 'STOP_LIMIT',
}

export enum TimeInForce {
  DAY = 'DAY',
  GTC = 'GTC',
  IOC = 'IOC',
  FOK = 'FOK',
}

export enum AssetClass {
  US_STOCK = 'US_STOCK',
  CRYPTO = 'CRYPTO',
  INDIAN_STOCK = 'INDIAN_STOCK',
  FOREX = 'FOREX',
  COMMODITY = 'COMMODITY',
}

export class CreateOrderDto {
  @ApiProperty({ description: 'Virtual account ID' })
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Trading symbol', example: 'AAPL' })
  @IsString()
  @IsNotEmpty()
  symbol: string;

  @ApiProperty({ enum: AssetClass, default: AssetClass.US_STOCK })
  @IsEnum(AssetClass)
  assetClass: AssetClass;

  @ApiPropertyOptional({ description: 'Exchange name', example: 'NASDAQ' })
  @IsString()
  @IsOptional()
  exchange?: string;

  @ApiProperty({ enum: OrderSide })
  @IsEnum(OrderSide)
  side: OrderSide;

  @ApiProperty({ enum: OrderType })
  @IsEnum(OrderType)
  type: OrderType;

  @ApiPropertyOptional({ enum: TimeInForce, default: TimeInForce.GTC })
  @IsEnum(TimeInForce)
  @IsOptional()
  timeInForce?: TimeInForce;

  @ApiProperty({ description: 'Quantity to trade', example: '10' })
  @IsNumberString()
  qty: string;

  @ApiPropertyOptional({ description: 'Limit price (required for LIMIT orders)' })
  @IsNumberString()
  @IsOptional()
  @ValidateIf((o) => o.type === OrderType.LIMIT || o.type === OrderType.STOP_LIMIT)
  limitPrice?: string;

  @ApiPropertyOptional({ description: 'Stop price (required for STOP orders)' })
  @IsNumberString()
  @IsOptional()
  @ValidateIf((o) => o.type === OrderType.STOP || o.type === OrderType.STOP_LIMIT)
  stopPrice?: string;

  @ApiPropertyOptional({ description: 'Currency', default: 'USD' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional({ description: 'Client-defined order ID for deduplication' })
  @IsString()
  @IsOptional()
  clientOrderId?: string;

  @ApiPropertyOptional({ description: 'Optional notes about this order' })
  @IsString()
  @IsOptional()
  notes?: string;
}
