import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { type AppConfigService, NodeEnv } from './config/env.validation.js';
import { configureApp } from './configure-app.js';
import { setupSwagger } from './swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  // Runs onModuleDestroy/onApplicationShutdown hooks on SIGTERM/SIGINT:
  // in-flight requests drain, Prisma disconnects, Firestore channels close.
  app.enableShutdownHooks();

  const server = app.getHttpServer();
  // Outlive typical load-balancer idle timeouts (e.g. AWS ALB = 60s).
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const config = app.get<AppConfigService>(ConfigService);
  // API docs are for development and testing; don't expose the schema in production.
  const docsEnabled = config.get('NODE_ENV', { infer: true }) !== NodeEnv.Production;
  if (docsEnabled) setupSwagger(app);

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`Chat backend listening on :${port}`, 'Bootstrap');
  if (docsEnabled) Logger.log(`API docs: http://localhost:${port}/docs`, 'Bootstrap');
}

await bootstrap();
