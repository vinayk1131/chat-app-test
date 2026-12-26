import type { NestExpressApplication } from '@nestjs/platform-express';

/** HTTP-level settings shared by main.ts and the e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.useBodyParser('json', { limit: '32kb' });
}
