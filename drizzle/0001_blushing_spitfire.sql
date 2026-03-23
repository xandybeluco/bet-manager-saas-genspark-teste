CREATE TABLE `bets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`operationId` int NOT NULL,
	`bookmakerId` int NOT NULL,
	`odds` decimal(8,4) NOT NULL,
	`stake` decimal(12,2) NOT NULL,
	`betType` enum('back','lay') NOT NULL,
	`isExchangeBet` int NOT NULL DEFAULT 0,
	`exchangeCommission` decimal(5,2) NOT NULL DEFAULT '4.5',
	`liability` decimal(12,2) NOT NULL DEFAULT '0',
	`profit` decimal(12,2) NOT NULL DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bookmakers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`balance` decimal(12,2) NOT NULL DEFAULT '0',
	`totalDeposited` decimal(12,2) NOT NULL DEFAULT '0',
	`totalWithdrawn` decimal(12,2) NOT NULL DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bookmakers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`bookmakerId` int NOT NULL,
	`movementType` enum('deposit','withdrawal','transfer') NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`targetBookmakerId` int,
	`date` timestamp NOT NULL,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `operations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`date` timestamp NOT NULL,
	`eventName` varchar(255) NOT NULL,
	`sport` varchar(100) NOT NULL,
	`operationType` enum('arbitrage','freebet','odds_boost','normal_bet','double_green') NOT NULL,
	`totalStake` decimal(12,2) NOT NULL DEFAULT '0',
	`totalReturn` decimal(12,2) NOT NULL DEFAULT '0',
	`profit` decimal(12,2) NOT NULL DEFAULT '0',
	`roi` decimal(8,4) NOT NULL DEFAULT '0',
	`result` enum('green','red','cashout','cancelled') NOT NULL,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `operations_id` PRIMARY KEY(`id`)
);
