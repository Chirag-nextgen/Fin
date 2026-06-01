import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class CreateAlertDto {
  @ApiProperty({ example: 'AAPL' })
  @IsString()
  symbol: string;

  @ApiProperty({ enum: ['ABOVE', 'BELOW', 'PERCENT_CHANGE'] })
  @IsEnum(['ABOVE', 'BELOW', 'PERCENT_CHANGE'])
  condition: 'ABOVE' | 'BELOW' | 'PERCENT_CHANGE';

  @ApiPropertyOptional({ example: 200 })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  targetPrice?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  percentChange?: number;
}

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('alerts')
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a price alert' })
  createAlert(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAlertDto,
  ) {
    return this.notificationsService.createAlert(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all price alerts for current user' })
  listAlerts(@CurrentUser('id') userId: string) {
    return this.notificationsService.listAlerts(userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a price alert' })
  deleteAlert(
    @Param('id') alertId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.notificationsService.deleteAlert(alertId, userId);
  }
}
