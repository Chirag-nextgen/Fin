import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import helmet from 'helmet';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security
  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());

  // CORS
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  // Global JWT guard - all routes protected unless @Public() decorator used
  const reflector = app.get(Reflector);
  // Note: JwtAuthGuard is applied per-controller/route with @UseGuards(JwtAuthGuard)
  // Global guard would need to be set here for universal protection

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('Fin Trading API')
    .setDescription('Paper trading platform API - simulate trades without real money')
    .setVersion('1.0')
    .addBearerAuth()
    .addCookieAuth('refresh_token')
    .addTag('auth', 'Authentication endpoints')
    .addTag('users', 'User profile management')
    .addTag('accounts', 'Virtual trading accounts')
    .addTag('market-data', 'Real-time and historical market data')
    .addTag('orders', 'Paper trading order management')
    .addTag('portfolio', 'Portfolio positions and analytics')
    .addTag('ai-agent', 'AI market analyst')
    .addTag('watchlists', 'Symbol watchlists')
    .addTag('notifications', 'Price alerts and notifications')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`Fin API running on port ${port}`);
  console.log(`Swagger docs: http://localhost:${port}/api/docs`);
}

bootstrap();
