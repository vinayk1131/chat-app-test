import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Read leniently: `prisma generate` (run on install/build) needs no database.
  // Migrate commands fail with a clear connection error if this is empty.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
