import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { IsString, IsOptional, IsNumber, Min, Max, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { AccountsService } from './accounts.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class CreateAccountDto {
  @ApiProperty({ example: 'Growth Portfolio' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'USD', default: 'USD' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiProperty({ example: 100000, minimum: 100, maximum: 10000000 })
  @IsNumber()
  @Min(100)
  @Max(10_000_000)
  @Type(() => Number)
  startingBalance: number;
}

@ApiTags('accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('accounts')
export class AccountsController {
  constructor(private accountsService: AccountsService) {}

  @Get()
  @ApiOperation({ summary: "List all user's virtual accounts" })
  listAccounts(@CurrentUser('id') userId: string) {
    return this.accountsService.listAccounts(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get account details with totals' })
  getAccount(
    @Param('id') accountId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.accountsService.getAccount(accountId, userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new virtual account' })
  createAccount(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAccountDto,
  ) {
    return this.accountsService.createAccount(userId, dto);
  }

  @Post(':id/reset')
  @ApiOperation({ summary: 'Reset account to starting balance' })
  resetAccount(
    @Param('id') accountId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.accountsService.resetAccount(accountId, userId);
  }

  @Get(':id/ledger')
  @ApiOperation({ summary: 'Get paginated transaction history' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  getLedger(
    @Param('id') accountId: string,
    @CurrentUser('id') userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    return this.accountsService.getLedger(accountId, userId, page, pageSize);
  }

  @Get(':id/snapshots')
  @ApiOperation({ summary: 'Get portfolio snapshots for equity curve' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getSnapshots(
    @Param('id') accountId: string,
    @CurrentUser('id') userId: string,
    @Query('limit', new DefaultValuePipe(90), ParseIntPipe) limit: number,
  ) {
    return this.accountsService.getSnapshots(accountId, userId, limit);
  }
}
