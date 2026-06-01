import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Clean existing demo data
  const existingUser = await prisma.user.findUnique({
    where: { email: 'demo@fin.app' },
  });
  if (existingUser) {
    await prisma.user.delete({ where: { id: existingUser.id } });
  }

  // Create demo user
  const passwordHash = await bcrypt.hash('Demo1234!', 12);
  const user = await prisma.user.create({
    data: {
      email: 'demo@fin.app',
      passwordHash,
      name: 'Demo Trader',
    },
  });

  console.log(`Created user: ${user.email}`);

  // Create virtual account
  const account = await prisma.virtualAccount.create({
    data: {
      userId: user.id,
      name: 'Main Portfolio',
      currency: 'USD',
      cashBalance: 100000,
      startingBalance: 100000,
    },
  });

  console.log(`Created account: ${account.name} with $${account.startingBalance}`);

  // Create initial ledger entry
  await prisma.ledgerEntry.create({
    data: {
      accountId: account.id,
      type: 'DEPOSIT',
      amount: 100000,
      balance: 100000,
      description: 'Initial deposit',
    },
  });

  // Create default watchlist
  const watchlist = await prisma.watchlist.create({
    data: {
      userId: user.id,
      name: 'My Watchlist',
    },
  });

  const watchlistSymbols = [
    { symbol: 'AAPL', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
    { symbol: 'MSFT', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
    { symbol: 'GOOGL', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
    { symbol: 'TSLA', assetClass: 'US_STOCK', exchange: 'NASDAQ' },
    { symbol: 'BTC/USDT', assetClass: 'CRYPTO', exchange: 'BINANCE' },
  ];

  await prisma.watchlistItem.createMany({
    data: watchlistSymbols.map((s) => ({
      watchlistId: watchlist.id,
      ...s,
    })),
  });

  console.log(`Created watchlist: ${watchlist.name} with ${watchlistSymbols.length} symbols`);
  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
