import { Global, Inject, Logger, Module, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, deleteApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { EnvironmentVariables } from '../config/env.validation.js';

/** Injection token for the Firestore instance. */
export const FIRESTORE = Symbol('FIRESTORE');

const APP_NAME = 'chat-backend';

function createFirestore(config: ConfigService<EnvironmentVariables, true>): Firestore {
  // A named app avoids clashing with any default app another library may create.
  const app: App =
    getApps().find((a) => a.name === APP_NAME) ??
    initializeApp(
      {
        projectId: config.get('FIREBASE_PROJECT_ID', { infer: true }),
        credential: cert({
          projectId: config.get('FIREBASE_PROJECT_ID', { infer: true }),
          clientEmail: config.get('FIREBASE_CLIENT_EMAIL', { infer: true }),
          // Env files usually store the PEM on one line with literal "\n".
          privateKey: config.get('FIREBASE_PRIVATE_KEY', { infer: true }).replace(/\\n/g, '\n'),
        }),
      },
      APP_NAME,
    );

  const firestore = getFirestore(app);
  firestore.settings({ ignoreUndefinedProperties: true });
  return firestore;
}

@Global()
@Module({
  providers: [{ provide: FIRESTORE, inject: [ConfigService], useFactory: createFirestore }],
  exports: [FIRESTORE],
})
export class FirebaseModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(FirebaseModule.name);

  constructor(@Inject(FIRESTORE) private readonly firestore: Firestore) {}

  async onModuleInit(): Promise<void> {
    await this.firestore.collection('chats').limit(1).get();
  }

  async onApplicationShutdown(): Promise<void> {
    const errors: unknown[] = [];

    try {
      await this.firestore.terminate();
    } catch (error) {
      errors.push(error);
      this.logger.error(
        'Failed to terminate the Firestore client',
        error instanceof Error ? error.stack : String(error),
      );
    }

    const app = getApps().find((a) => a.name === APP_NAME);
    if (app) {
      try {
        await deleteApp(app);
      } catch (error) {
        errors.push(error);
        this.logger.error('Failed to delete the Firebase app', error instanceof Error ? error.stack : String(error));
      }
    }

    if (errors.length > 0) {
      throw new AggregateError(errors, 'Firebase shutdown cleanup failed');
    }
  }
}
