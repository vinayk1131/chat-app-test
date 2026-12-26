# Chat Backend

NestJS + TypeScript (strict) chat backend for 1:1 chats.

- **MySQL** (through **Prisma ORM**) stores users, chats and memberships.
- **Firebase Firestore** stores messages, read receipts and last-seen pointers.
- **JWT authentication** protects application APIs; revocable refresh sessions are stored as hashes in MySQL.

## Setup

Prerequisites: Node 22.18+ and MySQL 8.0.16+.

```powershell
npm install
Copy-Item .env.example .env
# Edit .env and fill in the required values below.
docker compose up -d
npm run db:migrate:deploy
npm run db:seed-users
npm run start:dev
```

The API starts on http://localhost:3000.
The API requires MySQL and Firebase credentials at startup. The local auth-header option below avoids logging in for manual testing, but does not bypass database setup or authentication checks in production.

Production: `npm run build && npm run start:prod`. Run `npm run db:migrate:deploy` as a release step.
For existing installations, run `npm run db:purge-group-chat-data` before deploying the schema migration. This permanently deletes group-chat Firestore documents and nested messages; the migration then removes group rows and group-only MySQL columns. Back up the databases first. Fresh installations can skip the purge command.

### Environment

| Variable | Description |
|---|---|
| `DATABASE_URL` | `mysql://user:password@host:3306/chat` |
| `DB_CONNECTION_LIMIT` | Pool size (default 10) |
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account email |
| `FIREBASE_PRIVATE_KEY` | Service account private key, quoted; `\n` sequences are converted to newlines |
| `JWT_ACCESS_SECRET` | Random secret of at least 32 characters for access tokens |
| `JWT_REFRESH_SECRET` | Different random secret of at least 32 characters for 7-day refresh tokens |
| `PORT`, `NODE_ENV` | Optional (defaults: 3000, development) |
| `LOCAL_TEST_AUTH_KEY` | Optional 32+ character secret for local-only header authentication; never set in production |

The Firebase values come from Firebase console → Project settings → Service accounts → *Generate new private key*. All variables are checked at startup: the app refuses to start and lists every missing or invalid value. Startup also verifies that MySQL and Firestore can each complete a query; the server does not start if either database is unreachable.
Generate each JWT secret separately with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Never commit `.env` or use the example secret values in production.

## API

**Interactive docs (Swagger UI): http://localhost:3000/docs**. The OpenAPI JSON is at `/docs/json`. Import [`thunder-client/chat-backend.openapi.json`](./thunder-client/chat-backend.openapi.json) into Thunder Client from the Collection tab's Import menu; see [`thunder-client/README.md`](./thunder-client/README.md) for the two-user workflow. Docs are turned off when `NODE_ENV=production`.

User and chat IDs are UUIDs. Errors use one shape: `{ "error": { "code", "message", "details?" } }`. The codes include `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409) and `CONTENTION` (503, with `Retry-After`).
Every successful API response is wrapped as `{ "success": true, "message": "Success", "data": ... }`. The response values in the endpoint tables below describe the contents of `data`; errors retain the `{ "error": ... }` shape.

### Authentication

| Method & path | Body | Result |
|---|---|---|
| `POST /auth/register` | `{ email, password, displayName? }` | Creates an account and returns the user profile; log in separately to receive tokens |
| `POST /auth/login` | `{ email, password }` | Returns an access token |
| `POST /auth/refresh` | Refresh cookie (no body) | Rotates the refresh token and returns a new access token |
| `POST /auth/logout` | Refresh cookie (no body) | Revokes that refresh session and clears the cookie |

Use the returned access token as `Authorization: Bearer <accessToken>`. Access tokens expire after **1 day in development/test** and **30 minutes in production**; the existing `NODE_ENV` selects the duration, so no additional local environment variable is needed. The longer non-production lifetime is only for local testing. The **7-day refresh token** is only sent as an `HttpOnly`, `SameSite=Strict` cookie scoped to `/auth`; it is never returned in JSON. In production the cookie also has `Secure`. Refresh tokens rotate on use, and only their SHA-256 hashes are stored in MySQL. Passwords must be 12-128 characters.

### Local test users

Run `npm run db:seed-users` to build the app and upsert two local test accounts into MySQL. The script uses the same password hashing as registration and refuses to run when `NODE_ENV=production`. Set `NODE_ENV=development` or `NODE_ENV=test` and configure `DATABASE_URL` first.

| Name | Email | Password |
|---|---|---|
| Ram | `ram@example.test` | `Ram-Local-Test-2026!` |
| Shyam | `shyam@example.test` | `Shyam-Local-Test-2026!` |

These are development-only credentials; do not use them in production. Log in through `POST /auth/login` to receive each account's access token and user ID.

Registration, login, refresh, logout, and the `/health` and `/ready` infrastructure probes are public. In normal use, all user, chat, and message APIs require a bearer access token. The development-only local header mode described below is the sole exception. With bearer auth, the user ID is taken from the verified token, not request bodies; chat membership is checked per operation. Accounts created before the auth migration have no email/password and cannot log in without a separate account recovery flow.
Registration and login are limited to 5 requests per minute per IP; refresh and logout are limited to 30 per minute per IP. For multi-instance deployments, also configure rate limiting at the shared ingress.

### Local assignment testing without access tokens

For local testing only, you can configure `LOCAL_TEST_AUTH_KEY` in `.env` to a random value of at least 32 characters. Generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Restart the API after changing `.env`. For a protected request, send `X-Local-Auth-Key` (the configured value). Identify the acting user in the request body for send-message (`senderId`), read-receipt and last-seen (`userId`) requests; the user-chat list takes it from its `:userId` path parameter. Use `X-User-Id` for routes that have no user ID in their body or path. This mode is accepted only when `NODE_ENV=development` and the connection is from loopback (`localhost`); the application refuses to start in production if `LOCAL_TEST_AUTH_KEY` is set. Do not expose this development server to an untrusted network. A valid bearer access token continues to work normally and takes precedence over local headers. Never commit the `.env` value or paste it into shared documentation.

The seed command prints each user's ID. Set the values below from that output and from `.env` before running the examples:

```powershell
$localKey = '<LOCAL_TEST_AUTH_KEY from .env>'
$ramId = '<Ram user ID printed by db:seed-users>'
$shyamId = '<Shyam user ID printed by db:seed-users>'
```

Create or retrieve the direct chat:

```powershell
curl.exe -X POST "http://localhost:3000/chat/create" `
  -H "X-Local-Auth-Key: $localKey" `
  -H "X-User-Id: $ramId" `
  -H "Content-Type: application/json" `
  -d "{`"userAId`":`"$ramId`",`"userBId`":`"$shyamId`"}"
```

Copy `data.chatId` from the response, then set it and send a message:

```powershell
$chatId = '<chatId from the create response>'

curl.exe -X POST "http://localhost:3000/chat/$chatId/message/send" `
  -H "X-Local-Auth-Key: $localKey" `
  -H "Content-Type: application/json" `
  -d "{`"senderId`":`"$ramId`",`"text`":`"Hi Shyam!`"}"
```

For Postman, set `baseUrl`, `localAuthKey`, `chatId`, and `ramUserId` in a local Postman environment, then import this cURL via **Import → Raw text**:

```bash
curl --location --request POST '{{baseUrl}}/chat/{{chatId}}/message/send' \
--header 'X-Local-Auth-Key: {{localAuthKey}}' \
--header 'Content-Type: application/json' \
--data-raw '{"senderId":"{{ramUserId}}","text":"Hi Shyam!"}'
```

Keep the Postman environment local/private; do not export or commit the `localAuthKey` value.

Copy `data.id` from the send response as the message ID. The following examples fetch messages, record Shyam reading Ram's message, update Shyam's last-seen pointer, and list Shyam's chats:

```powershell
$messageId = '<message id from the send response>'

curl.exe -X GET "http://localhost:3000/chat/$chatId/messages?limit=50" `
  -H "X-Local-Auth-Key: $localKey" `
  -H "X-User-Id: $shyamId"

curl.exe -X POST "http://localhost:3000/chat/$chatId/message/$messageId/read" `
  -H "X-Local-Auth-Key: $localKey" `
  -H "Content-Type: application/json" `
  -d "{`"userId`":`"$shyamId`"}"

curl.exe -X POST "http://localhost:3000/chat/$chatId/lastseen" `
  -H "X-Local-Auth-Key: $localKey" `
  -H "Content-Type: application/json" `
  -d "{`"userId`":`"$shyamId`",`"messageId`":`"$messageId`"}"

curl.exe -X GET "http://localhost:3000/user/$shyamId/chats?limit=50" `
  -H "X-Local-Auth-Key: $localKey"
```

To check last-seen pointers for both chat members, use `GET /chat/$chatId/lastseen` with either member's auth headers.

### Required endpoints

| # | Method & path | Body / query | Response |
|---|---|---|---|
| 1 | `POST /chat/create` | `{ userAId, userBId }` (caller must be one of them) | `201 { chatId, created: true }`, or `200 { chatId, created: false }` if the chat already exists |
| 2 | `POST /chat/:chatId/message/send` | `{ senderId?, text, clientMessageId? }` | `201` message (`200` on an idempotent retry); local-header auth requires `senderId`, bearer auth derives it from the token and checks it if supplied |
| 3 | `GET /chat/:chatId/messages` | `?limit=50&before=<seq>` | `{ messages: [...oldest first], nextCursor }` |
| 4 | `POST /chat/:chatId/message/:messageId/read` | `{ userId? }` | `{ readAt, updated }`; local-header auth requires `userId`, bearer auth derives it from the token |
| 5 | `POST /chat/:chatId/lastseen` | `{ messageId, userId? }` | `{ lastSeenMessageId, lastSeenSeq, updated }`; local-header auth requires `userId` |
| 6 | `GET /user/:userId/chats` | `?limit=50&cursor=` (user ID must match token or local auth identity) | `{ chats: [{ chatId, type, memberIds, ... }], nextCursor }` |

Message shape:

```json
{ "id": "KggBrHAHfkE8tKsBPq45", "chatId": "…", "senderId": "…", "text": "Hi Bob",
  "seq": 1, "createdAt": "2026-12-25T10:19:16.301Z", "editedAt": null,
  "deleted": false, "deletedAt": null, "readBy": { "<userId>": "2026-12-25T10:19:17.002Z" } }
```

### Supporting and bonus endpoints

| Method & path | Body | Notes |
|---|---|---|
| `GET /users/:userId` | | |
| `GET /chat/:chatId/lastseen` | No user ID; identity comes from the token | Last-seen pointer of every member |
| `GET /chat/:chatId` | No user ID; identity comes from the token | Direct chat with its members |
| `PATCH /chat/:chatId/message/:messageId` | `{ text }` | Edit (sender only) |
| `DELETE /chat/:chatId/message/:messageId` | No body | Soft delete (sender only) |
| `GET /health`, `GET /ready` | | Liveness, and readiness (checks MySQL and Firestore) |

## Design decisions

### Firestore layout

```
chats/{chatId}                         { lastSeq, lastMessageId, updatedAt }   ← per-chat counter
chats/{chatId}/messages/{messageId}    { senderId, text, seq, createdAt, editedAt, deletedAt, readBy{userId: ts} }
chats/{chatId}/memberStates/{userId}   { lastSeenMessageId, lastSeenSeq, updatedAt }
```

### Message ordering
Each message gets a **per-chat sequence number (`seq`) with no gaps**. It is assigned inside a Firestore transaction on the chat's counter document. `createdAt` is a server timestamp, but timestamps alone can tie. `seq` gives a strict order, a stable pagination cursor (`?before=<seq>`), and a cheap way to tell which of two messages is newer.

**Trade-off:** one counter document per chat handles about one message per second per chat before transactions start retrying. If a burst still can't get the lock after the retries, the API returns **`503 CONTENTION` with `Retry-After`**, not a 500.

### Idempotent sends
The optional `clientMessageId` (a UUID) becomes the Firestore document ID. A retry with the same `clientMessageId` returns the original message with the same `seq`, so no duplicate is created.

### Create-or-get for direct chats under concurrency
`chats.direct_key` holds `"<smallerUserId>:<largerUserId>"` and has a unique index. The service reads first; if the chat doesn't exist, it inserts. When two requests race, the unique index lets only one insert succeed. The other gets Prisma error `P2002` and reads the row the winner created. Both callers get the same chat, whichever order the user IDs come in.

### Read receipts and last seen
- **Read receipts** are stored on the message as `readBy.{userId}`. Marking a message read again keeps the first read time. A sender "reading" their own message isn't recorded.
- **Last seen** only moves forward. The update compares `seq` inside a transaction, so a late request for an older message can't move the pointer back.

### Edits and deletes
An edit keeps the message's `seq` and sets `editedAt`. A delete is **soft**: the document stays, with `text: null` and `deleted: true`, so ordering, cursors and last-seen pointers that refer to it stay valid.

### Writing to two stores
A message is written to Firestore, which is the source of truth. Then MySQL's `chats.last_activity_at` is updated; it is only used to sort the chat list. This second update is best-effort: if it fails, the failure is logged and the send still succeeds. The update only ever moves the timestamp forward, so it's safe to repeat. It uses the app clock, the same clock as the other MySQL timestamps. If strict consistency were needed, an outbox pattern would be the next step.

### Other details
- Validation: global `ValidationPipe` with class-validator DTOs (whitelisted, unknown fields rejected). Errors include field-level `details`.
- One global exception filter produces every error response. Unexpected errors are logged in full and returned as a generic 500.
- The chat list uses keyset pagination on `(last_activity_at, id)`, so pages don't skip or repeat chats when new chats are added.
- A request-logging middleware writes one log line per request and sets `x-request-id` on every response, reusing the caller's value when one is sent.
- Graceful shutdown (`enableShutdownHooks`): Prisma disconnects and the Firestore connection is closed on SIGTERM.

## Project layout

```
prisma/
  schema.prisma           users, chats, chat_members
  migrations/             SQL migrations (includes CHECK constraints)
src/
  main.ts                 bootstrap
  app.module.ts           root module, global pipe and filter, middleware
  auth/                   registration, login, JWT guard, refresh-session rotation
  config/                 environment validation
  prisma/                 PrismaService (MariaDB/MySQL driver adapter)
  firebase/               Firestore provider (service-account credentials)
  common/                 exceptions, exception filter, validation, request logger
  users/                  controller, service, repository, DTOs
  chats/                  controller, service (rules and authorisation), repository (Prisma), DTOs
  messages/               controller, service, repository (Firestore), DTOs
  health/                 liveness and readiness
  swagger.ts              OpenAPI setup (request schemas come from DTOs through the Nest CLI Swagger plugin)
```
