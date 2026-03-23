ALTER TABLE `operations` MODIFY COLUMN `operationType` enum('simple_bet','double_attempt','arbitrage','odds_boost','freebet','freebet_extraction') NOT NULL;--> statement-breakpoint
ALTER TABLE `operations` MODIFY COLUMN `result` enum('pending','green','red','cashout','cancelled') NOT NULL DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE `bets` ADD `isFreebet` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bets` ADD `boostType` enum('none','25','30','50') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `bets` ADD `finalOdds` decimal(8,4) NOT NULL;--> statement-breakpoint
ALTER TABLE `operations` ADD `cashoutProfit` decimal(12,2);