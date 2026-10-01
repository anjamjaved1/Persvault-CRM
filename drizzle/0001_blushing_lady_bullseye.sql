ALTER TABLE `sessions` ADD `second_verified` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `pin_salt` text;--> statement-breakpoint
ALTER TABLE `users` ADD `pin_verifier` text;