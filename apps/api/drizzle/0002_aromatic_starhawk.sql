DROP INDEX `users_token_hash`;--> statement-breakpoint
DROP INDEX `users_recovery_hash`;--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `token_hash`;--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `recovery_hash`;