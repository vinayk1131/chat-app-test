-- Firestore data for group chat IDs must be purged with
-- `npm run db:purge-group-chat-data` before applying this migration.
DELETE cm
FROM `chat_members` AS cm
INNER JOIN `chats` AS c ON c.`id` = cm.`chat_id`
WHERE c.`type` = 'group';

DELETE FROM `chats` WHERE `type` = 'group';

ALTER TABLE `chats`
  DROP CHECK `chats_group_has_name`,
  DROP CHECK `chats_direct_has_no_name`,
  DROP COLUMN `name`,
  MODIFY COLUMN `direct_key` VARCHAR(73) NOT NULL,
  MODIFY COLUMN `type` ENUM('direct') NOT NULL;

ALTER TABLE `chat_members`
  DROP COLUMN `role`;
