import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WatchlistsService } from './watchlists.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class CreateWatchlistDto {
  @ApiProperty({ example: 'Tech Stocks' })
  @IsString()
  name: string;
}

class UpdateWatchlistDto {
  @ApiProperty({ example: 'Updated Name' })
  @IsString()
  name: string;
}

class AddWatchlistItemDto {
  @ApiProperty({ example: 'AAPL' })
  @IsString()
  symbol: string;

  @ApiProperty({ example: 'US_STOCK', enum: ['US_STOCK', 'CRYPTO', 'INDIAN_STOCK', 'FOREX', 'COMMODITY'] })
  @IsString()
  assetClass: string;

  @ApiPropertyOptional({ example: 'NASDAQ' })
  @IsString()
  @IsOptional()
  exchange?: string;
}

@ApiTags('watchlists')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('watchlists')
export class WatchlistsController {
  constructor(private watchlistsService: WatchlistsService) {}

  @Get()
  @ApiOperation({ summary: "List user's watchlists" })
  listWatchlists(@CurrentUser('id') userId: string) {
    return this.watchlistsService.listWatchlists(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new watchlist' })
  createWatchlist(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateWatchlistDto,
  ) {
    return this.watchlistsService.createWatchlist(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a watchlist' })
  updateWatchlist(
    @Param('id') watchlistId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateWatchlistDto,
  ) {
    return this.watchlistsService.updateWatchlist(watchlistId, userId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a watchlist' })
  deleteWatchlist(
    @Param('id') watchlistId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.watchlistsService.deleteWatchlist(watchlistId, userId);
  }

  @Post(':id/items')
  @ApiOperation({ summary: 'Add a symbol to a watchlist' })
  addItem(
    @Param('id') watchlistId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AddWatchlistItemDto,
  ) {
    return this.watchlistsService.addItem(watchlistId, userId, dto);
  }

  @Delete(':id/items/:itemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a symbol from a watchlist' })
  removeItem(
    @Param('id') watchlistId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.watchlistsService.removeItem(watchlistId, itemId, userId);
  }
}
