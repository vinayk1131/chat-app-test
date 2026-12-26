# Start the API with npm run start:dev. Run these requests one at a time.
# Use the IDs and access tokens returned by register, login, and chat requests.
# In PowerShell, escape JSON quotes as `\"` in the cURL request bodies.

$baseUrl = 'http://localhost:3000'
$aliceCookieJar = Join-Path $env:TEMP 'chat-backend-alice-cookies.txt'
$bobCookieJar = Join-Path $env:TEMP 'chat-backend-bob-cookies.txt'

$aliceUserId = 'PASTE_ALICE_USER_ID'
$bobUserId = 'PASTE_BOB_USER_ID'
$userId = $aliceUserId
$chatId = 'PASTE_CHAT_ID'
$messageId = 'PASTE_MESSAGE_ID'
$aliceToken = 'PASTE_ALICE_ACCESS_TOKEN'
$bobToken = 'PASTE_BOB_ACCESS_TOKEN'

# Health
curl.exe -i -X GET "$baseUrl/health"
curl.exe -i -X GET "$baseUrl/ready"

# Authentication
curl.exe -i -X POST "$baseUrl/auth/register" -H 'Content-Type: application/json' --data-raw '{\"email\":\"alice@example.com\",\"password\":\"ChatTest-Alice-2026!\",\"displayName\":\"Alice\"}'

curl.exe -i -X POST "$baseUrl/auth/register" -H 'Content-Type: application/json' --data-raw '{\"email\":\"bob@example.com\",\"password\":\"ChatTest-Bob-2026!\",\"displayName\":\"Bob\"}'


curl.exe -i -X POST "$baseUrl/auth/login" -H 'Content-Type: application/json' -b $aliceCookieJar -c $aliceCookieJar --data-raw '{\"email\":\"alice@example.com\",\"password\":\"ChatTest-Alice-2026!\"}'

curl.exe -i -X POST "$baseUrl/auth/login" -H 'Content-Type: application/json' -b $bobCookieJar -c $bobCookieJar --data-raw '{\"email\":\"bob@example.com\",\"password\":\"ChatTest-Bob-2026!\"}'

# Users
curl.exe -i -X GET "$baseUrl/users/$userId" -H "Authorization: Bearer $aliceToken"

# Chats
$chatBody = '{\"userAId\":\"' + $aliceUserId + '\",\"userBId\":\"' + $bobUserId + '\"}'
curl.exe -i -X POST "$baseUrl/chat/create" -H "Authorization: Bearer $aliceToken" -H 'Content-Type: application/json' --data-raw $chatBody
curl.exe -i -X GET "$baseUrl/user/$userId/chats?limit=50" -H "Authorization: Bearer $aliceToken"
curl.exe -i -X GET "$baseUrl/chat/$chatId" -H "Authorization: Bearer $aliceToken"

# Messages
$sendBody = '{\"text\":\"HiBob!\"}'
curl.exe -i -X POST "$baseUrl/chat/$chatId/message/send" -H "Authorization: Bearer $aliceToken" -H 'Content-Type: application/json' --data-raw $sendBody
curl.exe -i -X GET "$baseUrl/chat/$chatId/messages?limit=50" -H "Authorization: Bearer $aliceToken"
curl.exe -i -X POST "$baseUrl/chat/$chatId/message/$messageId/read" -H "Authorization: Bearer $bobToken"
curl.exe -i -X GET "$baseUrl/chat/$chatId/lastseen" -H "Authorization: Bearer $aliceToken"
$lastSeenBody = '{\"messageId\":\"' + $messageId + '\"}'
curl.exe -i -X POST "$baseUrl/chat/$chatId/lastseen" -H "Authorization: Bearer $aliceToken" -H 'Content-Type: application/json' --data-raw $lastSeenBody
$editBody = '{\"text\":\"HiBob-edited!\"}'
curl.exe -i -X PATCH "$baseUrl/chat/$chatId/message/$messageId" -H "Authorization: Bearer $aliceToken" -H 'Content-Type: application/json' --data-raw $editBody
curl.exe -i -X DELETE "$baseUrl/chat/$chatId/message/$messageId" -H "Authorization: Bearer $aliceToken"

# Run these at the end; refresh returns a new access token.
curl.exe -i -X POST "$baseUrl/auth/refresh" -b $aliceCookieJar -c $aliceCookieJar
curl.exe -i -X POST "$baseUrl/auth/logout" -b $aliceCookieJar -c $aliceCookieJar
