import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Serves Swagger UI at /docs and the OpenAPI JSON at /docs/json. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Chat Backend API')
    .setDescription(
      [
        '1:1 chat backend.',
        '',
        '- **MySQL (Prisma)**: users, chats, memberships',
        '- **Firestore**: messages, read receipts, last-seen pointers',
        '',
        'Successful responses use `{ "success": true, "message": "Success", "data": ... }`. Errors use the shape `{ "error": { "code", "message", "details?" } }`.',
        'User and chat IDs are UUIDs. Messages are ordered by a per-chat `seq`; pass a page\'s `nextCursor` as `?before=` to load older messages.',
      ].join('\n'),
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag('Chats', 'Direct chats and user chat lists')
    .addTag('Messages', 'Sending, listing, read receipts, last seen, edit and delete')
    .addTag('Users')
    .addTag('Health')
    .build();

  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: 'docs/json',
    customSiteTitle: 'Chat Backend API',
    swaggerOptions: { persistAuthorization: true, displayRequestDuration: true, tryItOutEnabled: true },
  });
}
