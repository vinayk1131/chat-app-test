# API cURL requests

Postman mein **Import → Raw text** chuno aur neeche se ek cURL command paste karo. Har request ko alag import karo.

Environment variables:

| Variable | Value |
| --- | --- |
| `baseUrl` | `http://localhost:3000` |
| `aliceUserId` | `275bf65d-af6a-4b3b-b3ed-1b8c15d97e1b` |
| `bobUserId` | `b18d3309-d7bd-4c7e-b4c2-61ed4e0a851d` |
| `userId` | Alice's user ID |
| `chatId` | `c1ba38db-d91e-4474-a9ca-6e13c6f8f317` |
| `aliceToken` | Alice ke login response ka `data.accessToken` |
| `bobToken` | Bob ke login response ka `data.accessToken` |
| `messageId` | Messages response mein message ka `id` |

Tokens ko file mein save mat karo. Dono users pehle se registered hain, isliye registration requests skip kar sakte ho. Access tokens 15 minute mein expire hote hain.

## Health

```bash
curl --location --request GET '{{baseUrl}}/health'
```

```bash
curl --location --request GET '{{baseUrl}}/ready'
```

## Authentication

Registration examples—email pehle se registered ho to in requests ko skip karo ya email badlo.

```bash
curl --location --request POST '{{baseUrl}}/auth/register' \
--header 'Content-Type: application/json' \
--data-raw '{"email":"alice@example.com","password":"ChatTest-Alice-2026!","displayName":"Alice"}'
```

```bash
curl --location --request POST '{{baseUrl}}/auth/register' \
--header 'Content-Type: application/json' \
--data-raw '{"email":"bob@example.com","password":"ChatTest-Bob-2026!","displayName":"Bob"}'
```

```bash
curl --location --request POST '{{baseUrl}}/auth/login' \
--header 'Content-Type: application/json' \
--data-raw '{"email":"alice@example.com","password":"ChatTest-Alice-2026!"}'
```

```bash
curl --location --request POST '{{baseUrl}}/auth/login' \
--header 'Content-Type: application/json' \
--data-raw '{"email":"bob@example.com","password":"ChatTest-Bob-2026!"}'
```

Login requests set a refresh cookie. Postman keeps cookies for the same host; send these requests after logging in through Postman.

```bash
curl --location --request POST '{{baseUrl}}/auth/refresh'
```

```bash
curl --location --request POST '{{baseUrl}}/auth/logout'
```

## Users

```bash
curl --location --request GET '{{baseUrl}}/users/{{userId}}' \
--header 'Authorization: Bearer {{aliceToken}}'
```

## Chats

```bash
curl --location --request POST '{{baseUrl}}/chat/create' \
--header 'Authorization: Bearer {{aliceToken}}' \
--header 'Content-Type: application/json' \
--data-raw '{"userAId":"{{aliceUserId}}","userBId":"{{bobUserId}}"}'
```

```bash
curl --location --request GET '{{baseUrl}}/user/{{userId}}/chats?limit=50' \
--header 'Authorization: Bearer {{aliceToken}}'
```

```bash
curl --location --request GET '{{baseUrl}}/chat/{{chatId}}' \
--header 'Authorization: Bearer {{aliceToken}}'
```

## Messages

Bearer token se sender verify hota hai; `senderId` agar bhejo to token user se match hona chahiye. Local header auth ke liye `senderId` required hai.

```bash
curl --location --request POST '{{baseUrl}}/chat/{{chatId}}/message/send' \
--header 'Authorization: Bearer {{aliceToken}}' \
--header 'Content-Type: application/json' \
--data-raw '{"senderId":"{{aliceUserId}}","text":"HiBob!"}'
```

Send response ke `data.id` ko `messageId` variable mein rakho.

```bash
curl --location --request GET '{{baseUrl}}/chat/{{chatId}}/messages?limit=50' \
--header 'Authorization: Bearer {{aliceToken}}'
```

```bash
curl --location --request POST '{{baseUrl}}/chat/{{chatId}}/message/{{messageId}}/read' \
--header 'Authorization: Bearer {{bobToken}}'
```

```bash
curl --location --request GET '{{baseUrl}}/chat/{{chatId}}/lastseen' \
--header 'Authorization: Bearer {{aliceToken}}'
```

```bash
curl --location --request POST '{{baseUrl}}/chat/{{chatId}}/lastseen' \
--header 'Authorization: Bearer {{aliceToken}}' \
--header 'Content-Type: application/json' \
--data-raw '{"messageId":"{{messageId}}"}'
```

```bash
curl --location --request PATCH '{{baseUrl}}/chat/{{chatId}}/message/{{messageId}}' \
--header 'Authorization: Bearer {{aliceToken}}' \
--header 'Content-Type: application/json' \
--data-raw '{"text":"Edited message"}'
```

```bash
curl --location --request DELETE '{{baseUrl}}/chat/{{chatId}}/message/{{messageId}}' \
--header 'Authorization: Bearer {{aliceToken}}'
```

Delete request ko aakhir mein chalao; yeh message ko soft-delete karta hai.
