import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private redis: RedisService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) return null;

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) return null;

    const { passwordHash, mfaSecret, ...result } = user;
    return result;
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: dto.email.toLowerCase(),
          passwordHash,
          name: dto.name,
        },
      });

      // Create default virtual account
      const account = await tx.virtualAccount.create({
        data: {
          userId: newUser.id,
          name: 'Main Portfolio',
          currency: 'USD',
          cashBalance: 100000,
          startingBalance: 100000,
        },
      });

      // Initial ledger entry
      await tx.ledgerEntry.create({
        data: {
          accountId: account.id,
          type: 'DEPOSIT',
          amount: 100000,
          balance: 100000,
          description: 'Initial deposit',
        },
      });

      // Create default watchlist
      await tx.watchlist.create({
        data: {
          userId: newUser.id,
          name: 'My Watchlist',
          items: {
            create: [
              { symbol: 'AAPL', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
              { symbol: 'MSFT', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
              { symbol: 'BTC/USDT', assetClass: 'CRYPTO', exchange: 'BINANCE' },
            ],
          },
        },
      });

      return newUser;
    });

    const tokens = await this.generateTokens(user.id, user.email);

    const { passwordHash: _, mfaSecret: __, ...userOut } = user;
    return { user: userOut, ...tokens };
  }

  async login(userId: string, email: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        mfaEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const tokens = await this.generateTokens(userId, email);
    return { user, ...tokens };
  }

  async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token required');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET') || 'refresh-fallback-secret',
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const storedToken = await this.redis.get(`refresh:${payload.sub}`);
    if (!storedToken || storedToken !== refreshToken) {
      throw new UnauthorizedException('Refresh token expired or already used');
    }

    const tokens = await this.generateTokens(payload.sub, payload.email);
    return tokens;
  }

  async logout(userId: string) {
    await this.redis.del(`refresh:${userId}`);
    return { message: 'Logged out successfully' };
  }

  private async generateTokens(userId: string, email: string) {
    const payload = { sub: userId, email };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_SECRET') || 'fallback-secret-change-in-prod',
      expiresIn: '15m',
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_SECRET') || 'refresh-fallback-secret',
      expiresIn: '7d',
    });

    // Store refresh token in Redis (7 days TTL)
    await this.redis.set(`refresh:${userId}`, refreshToken, 7 * 24 * 60 * 60);

    return { accessToken, refreshToken };
  }
}
