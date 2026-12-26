CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`tree_id` text NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`report_count` integer DEFAULT 0 NOT NULL,
	`hidden` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `comments_tree_created` ON `comments` (`tree_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `comments_user_created` ON `comments` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`actor` text NOT NULL,
	`user_id` text,
	`tree_id` text,
	`species` text,
	`city` text,
	`area` text,
	`text` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_created` ON `events` (`created_at`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`read` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `notifications_user_read` ON `notifications` (`user_id`,`read`,`created_at`);--> statement-breakpoint
CREATE TABLE `reports` (
	`comment_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`comment_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `trees` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`species` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`city` text NOT NULL,
	`area` text NOT NULL,
	`note` text,
	`water_count` integer DEFAULT 0 NOT NULL,
	`last_watered_at` integer,
	`planted_at` integer NOT NULL,
	`day` text NOT NULL,
	`is_seed` integer DEFAULT false NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trees_one_per_day` ON `trees` (`user_id`,`day`);--> statement-breakpoint
CREATE INDEX `trees_lng_lat` ON `trees` (`lng`,`lat`);--> statement-breakpoint
CREATE INDEX `trees_city_area` ON `trees` (`city`,`area`);--> statement-breakpoint
CREATE INDEX `trees_planted_at` ON `trees` (`planted_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`username_key` text NOT NULL,
	`avatar` text NOT NULL,
	`gender` text,
	`token_hash` text NOT NULL,
	`recovery_hash` text NOT NULL,
	`points` integer DEFAULT 0 NOT NULL,
	`is_seed` integer DEFAULT false NOT NULL,
	`is_creator` integer DEFAULT false NOT NULL,
	`is_banned` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_key` ON `users` (`username_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_token_hash` ON `users` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_recovery_hash` ON `users` (`recovery_hash`);--> statement-breakpoint
CREATE INDEX `users_points` ON `users` (`points`);--> statement-breakpoint
CREATE TABLE `waters` (
	`id` text PRIMARY KEY NOT NULL,
	`tree_id` text NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `waters_once_per_tree_day` ON `waters` (`tree_id`,`user_id`,`day`);--> statement-breakpoint
CREATE INDEX `waters_user_day` ON `waters` (`user_id`,`day`);