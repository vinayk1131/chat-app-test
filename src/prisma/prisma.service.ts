import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { EnvironmentVariables } from '../config/env.validation.js';

/** Transaction-scoped client handed to `$transaction(async (tx) => ...)` callbacks. */
export type PrismaTx = Prisma.TransactionClient;

/**
 * Builds the MariaDB/MySQL driver pool config from a mysql:// URL. Parsing it
 * ourselves keeps credentials URL-decoded and lets us set driver options.
 */
function poolConfigFromUrl(databaseUrl: string, connectionLimit: number) {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit,
    // MySQL 8's default auth plugin (caching_sha2_password) needs this over non-TLS connections.
    allowPublicKeyRetrieval: true,
  };
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService<EnvironmentVariables, true>) {
    super({
      adapter: new PrismaMariaDb(
        poolConfigFromUrl(config.get('DATABASE_URL', { infer: true }), config.get('DB_CONNECTION_LIMIT', { infer: true })),
      ),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}
