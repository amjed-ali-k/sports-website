CREATE TABLE `push_follows` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`subscription_id` integer NOT NULL,
	`subject` text NOT NULL,
	`subject_id` integer NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `push_subscriptions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_follow_idx` ON `push_follows` (`subscription_id`,`subject`,`subject_id`);--> statement-breakpoint
CREATE INDEX `push_follow_subject_idx` ON `push_follows` (`subject`,`subject_id`);--> statement-breakpoint
CREATE TABLE `push_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`subscription_id` integer NOT NULL,
	`payload` text NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `push_subscriptions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_endpoint_unique` ON `push_subscriptions` (`endpoint`);--> statement-breakpoint
ALTER TABLE `group_items` ADD `starts_at` text;--> statement-breakpoint
ALTER TABLE `group_items` ADD `venue` text;--> statement-breakpoint
ALTER TABLE `group_items` ADD `mark_type` text;--> statement-breakpoint
ALTER TABLE `group_items` ADD `reminder_sent_at` text;--> statement-breakpoint
ALTER TABLE `group_results` ADD `mark` real;--> statement-breakpoint
ALTER TABLE `items` ADD `starts_at` text;--> statement-breakpoint
ALTER TABLE `items` ADD `venue` text;--> statement-breakpoint
ALTER TABLE `items` ADD `mark_type` text;--> statement-breakpoint
ALTER TABLE `items` ADD `reminder_sent_at` text;--> statement-breakpoint
ALTER TABLE `results` ADD `mark` real;