import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { MarketDataService } from './market-data.service';

@ApiTags('market-data')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('market-data')
export class MarketDataController {
  constructor(private readonly marketData: MarketDataService) {}

  @Get('quote/:symbol')
  @ApiOperation({ summary: 'Get real-time quote for a symbol' })
  getQuote(
    @Param('symbol') symbol: string,
    @Query('assetClass') assetClass?: string,
  ) {
    return this.marketData.getQuote(symbol, assetClass);
  }

  @Get('quotes')
  @ApiOperation({ summary: 'Get real-time quotes for multiple symbols' })
  getQuotes(
    @Query('symbols') symbolsStr: string,
    @Query('assetClass') assetClass?: string,
  ) {
    const symbols = symbolsStr?.split(',').map(s => s.trim()).filter(Boolean) || [];
    return this.marketData.getQuotes(symbols, assetClass);
  }

  @Get('history/:symbol')
  @ApiOperation({ summary: 'Get OHLCV history for a symbol' })
  getHistory(
    @Param('symbol') symbol: string,
    @Query('timeframe') timeframe: string = '1D',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('assetClass') assetClass?: string,
  ) {
    return this.marketData.getHistory(symbol, timeframe, from, to, assetClass);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search for symbols' })
  search(
    @Query('q') query: string,
    @Query('assetClass') assetClass?: string,
  ) {
    return this.marketData.search(query, assetClass);
  }

  @Get('movers/:market')
  @ApiOperation({ summary: 'Get top gainers and losers for a market' })
  getMovers(@Param('market') market: string) {
    return this.marketData.getMovers(market.toUpperCase());
  }

  @Get('news/:symbol')
  @ApiOperation({ summary: 'Get recent news for a symbol' })
  getNews(@Param('symbol') symbol: string) {
    return this.marketData.getNews(symbol);
  }

  @Get('indicators/:symbol')
  @ApiOperation({ summary: 'Get technical indicators for a symbol' })
  getIndicators(
    @Param('symbol') symbol: string,
    @Query('timeframe') timeframe: string = '1D',
  ) {
    return this.marketData.getTechnicalIndicators(symbol, timeframe);
  }
}
