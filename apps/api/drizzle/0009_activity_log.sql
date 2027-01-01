CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` integer NOT NULL,
	`admin_id` integer NOT NULL,
	`admin_name` text NOT NULL,
	`admin_role` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` integer,
	`program_kind` text,
	`program_id` integer,
	`summary` text NOT NULL,
	`details` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `activity_org_idx` ON `activity_log` (`organization_id`,`id`);--> statement-breakpoint
CREATE INDEX `activity_program_idx` ON `activity_log` (`program_kind`,`program_id`,`id`);