import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { hashPassword } from '../dist/auth/password.js';

const environment = process.env.NODE_ENV ?? 'development';
if (environment === 'production') {
  throw new Error('Refusing to seed test users when NODE_ENV=production');
}
if (environment !== 'development' && environment !== 'test') {
  throw new Error(`Refusing to seed test users for NODE_ENV=${environment}`);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const url = new URL(databaseUrl);
if (url.protocol !== 'mysql:') throw new Error('DATABASE_URL must use mysql://');

const connectionLimit = Number(process.env.DB_CONNECTION_LIMIT ?? 10);
if (!Number.isInteger(connectionLimit) || connectionLimit < 1) {
  throw new Error('DB_CONNECTION_LIMIT must be a positive integer');
}

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    connectionLimit,
    allowPublicKeyRetrieval: true,
  }),
});

const users = [
  { email: 'ram@example.test', password: 'Ram-Local-Test-2026!', displayName: 'Ram' },
  { email: 'shyam@example.test', password: 'Shyam-Local-Test-2026!', displayName: 'Shyam' },
];

try {
  await prisma.$connect();
  for (const user of users) {
    const passwordHash = await hashPassword(user.password);
    const seeded = await prisma.user.upsert({
      where: { email: user.email },
      create: { email: user.email, passwordHash, displayName: user.displayName },
      update: { passwordHash, displayName: user.displayName },
      select: { id: true, email: true, displayName: true },
    });
    console.log(`Seeded ${seeded.displayName} (${seeded.email}) with user ID ${seeded.id}`);
  }
} finally {
  await prisma.$disconnect();
}
