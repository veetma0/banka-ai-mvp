CREATE TABLE `visitors` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`demo` integer DEFAULT 0 NOT NULL,
	`seen` integer NOT NULL
);

--> statement-breakpoint
CREATE UNIQUE INDEX `visitors_token_unique` ON `visitors` (`token`);
--> statement-breakpoint
CREATE TABLE `spaces` (
	`visitor` text NOT NULL,
	`demo` integer NOT NULL,
	`profile` text NOT NULL,
	`favorites` text NOT NULL,
	`history` text DEFAULT '[]' NOT NULL,
	`context` text DEFAULT '{}' NOT NULL,
	`lock_key` text,
	`lock_until` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`visitor`, `demo`),
	FOREIGN KEY (`visitor`) REFERENCES `visitors`(`id`) ON UPDATE no action ON DELETE cascade
);

--> statement-breakpoint
CREATE TABLE `events` (
	`day` text NOT NULL,
	`visitor` text NOT NULL,
	`type` text NOT NULL,
	`game` text NOT NULL,
	`n` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `visitor`, `type`, `game`)
);

--> statement-breakpoint
CREATE TABLE `calls` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`visitor` text NOT NULL,
	`ip` text NOT NULL,
	`micros` integer NOT NULL,
	`input` integer,
	`output` integer,
	`status` text NOT NULL
);

--> statement-breakpoint
CREATE INDEX `calls_day` ON `calls` (`day`);
--> statement-breakpoint
CREATE TABLE `config` (
	`name` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);

--> statement-breakpoint
CREATE TABLE `rate_windows` (
	`bucket` text NOT NULL,
	`minute` integer NOT NULL,
	`n` integer NOT NULL,
	PRIMARY KEY(`bucket`, `minute`)
);

--> statement-breakpoint
CREATE INDEX `rate_windows_minute` ON `rate_windows` (`minute`);
