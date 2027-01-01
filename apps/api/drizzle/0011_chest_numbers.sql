CREATE TABLE `chest_numbers` (
	`event_id` integer NOT NULL,
	`participant_id` integer NOT NULL,
	`chest_no` text NOT NULL,
	PRIMARY KEY(`event_id`, `participant_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chest_numbers_event_no_idx` ON `chest_numbers` (`event_id`,`chest_no`);--> statement-breakpoint
-- Everybody keeps the number they had, in every event there is so far.
INSERT OR IGNORE INTO `chest_numbers` (`event_id`, `participant_id`, `chest_no`)
SELECT `events`.`id`, `participants`.`id`, trim(`participants`.`chest_no`)
FROM `events`
INNER JOIN `participants` ON `participants`.`organization_id` = `events`.`organization_id`
WHERE trim(coalesce(`participants`.`chest_no`, '')) <> ''
ORDER BY `participants`.`id`;
