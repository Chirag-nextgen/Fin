import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PortfolioService } from './portfolio.service';

@ApiTags('portfolio')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portfolio')
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get()
  @ApiOperation({ summary: 'Get positions with live P&L' })
  getPositions(@CurrentUser() user: any, @Query('accountId') accountId: string) {
    return this.portfolio.getPositions(user.id, accountId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Portfolio statistics: win rate, Sharpe, max drawdown' })
  getStats(@CurrentUser() user: any, @Query('accountId') accountId: string) {
    return this.portfolio.getStats(user.id, accountId);
  }

  @Get('performance')
  @ApiOperation({ summary: 'Equity curve data points for a date range' })
  getPerformance(
    @CurrentUser() user: any,
    @Query('accountId') accountId: string,
    @Query('range') range: string = '1M',
  ) {
    return this.portfolio.getPerformance(user.id, accountId, range);
  }

  @Get('allocation')
  @ApiOperation({ summary: 'Portfolio allocation by asset class' })
  getAllocation(@CurrentUser() user: any, @Query('accountId') accountId: string) {
    return this.portfolio.getAllocation(user.id, accountId);
  }
}
