ALTER TABLE `users`
  MODIFY `username` VARCHAR(32) NULL,
  ADD COLUMN `email` VARCHAR(254) NULL,
  ADD COLUMN `password_hash` VARCHAR(255) NULL,
  ADD UNIQUE INDEX `users_email_key` (`email`);

CREATE TABLE `refresh_sessions` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `refresh_sessions_user_expires_idx` (`user_id`, `expires_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `refresh_sessions_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
