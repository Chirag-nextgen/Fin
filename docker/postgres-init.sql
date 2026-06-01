-- Fin Trading Platform — PostgreSQL initialization
-- Extensions for UUID generation and decimal precision
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Ensure the fin database is ready for Prisma migrations
ALTER DATABASE fin SET timezone = 'UTC';
