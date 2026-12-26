CREATE TABLE `email_codes` (
	`email` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`sent_at` integer NOT NULL,
	`window_start` integer NOT NULL,
	`send_count` integer DEFAULT 1 NOT NULL,
	`ticket_hash` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_codes_ticket` ON `email_codes` (`ticket_hash`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `email` text;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (`email`);--> statement-breakpoint
-- Keep everyone signed in: move each user's existing device token into the new sessions table.
INSERT INTO `sessions` (`id`, `user_id`, `token_hash`, `created_at`) SELECT lower(hex(randomblob(16))), `id`, `token_hash`, `created_at` FROM `users`;
