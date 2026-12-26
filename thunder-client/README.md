# Thunder Client collection

PowerShell cURL commands for all API routes are in [`chat-backend.curl.ps1`](./chat-backend.curl.ps1).
Postman-importable cURL requests are in [`chat-backend.postman-curl.md`](./chat-backend.postman-curl.md).

Import `chat-backend.openapi.json` in VS Code:

1. Configure `.env` for local MySQL/Firebase, then run `npm run db:seed-users` to create the local Ram and Shyam accounts. The seed command refuses to run when `NODE_ENV=production`.
2. Start the API with `npm run start:dev`.
3. Open Thunder Client's **Collection** tab, choose **Import**, and select `chat-backend.openapi.json`.
4. Log in with Ram (`ram@example.test` / `Ram-Local-Test-2026!`) and Shyam (`shyam@example.test` / `Shyam-Local-Test-2026!`). Registration returns a user profile, not a token.
5. Use each login response's `data.accessToken` as that user's Bearer token, and save `data.user.id`.
6. In `POST /chat/create`, replace the example `userAId` and `userBId` with those returned user IDs. Use the resulting `data.chatId` in the chat and message path parameters.
7. Send a message as Ram. Use its returned `data.id` for the read, last-seen, edit, or delete requests. Use Shyam's token for reading Ram's message.

All successful responses wrap their result in `data`. Login sets a `refreshToken` cookie; use `/auth/refresh` or `/auth/logout` with Thunder Client's cookie handling enabled. Local/test access tokens last one day; production access tokens last 30 minutes, selected automatically using `NODE_ENV`. These test credentials must not be used in production. The collection includes the current direct-chat API only.

For local assignment testing without a bearer token, configure `LOCAL_TEST_AUTH_KEY` in `.env` and send it as `X-Local-Auth-Key`. Supply the acting user's ID in the send-message JSON body as `senderId`, in read-receipt/last-seen bodies as `userId`, in the path for the user-chat list, or as `X-User-Id` for routes without either. This option is restricted to loopback requests with `NODE_ENV=development`; production continues to require bearer tokens. See the project [README](../README.md#local-assignment-testing-without-access-tokens) for setup and cURL examples.
