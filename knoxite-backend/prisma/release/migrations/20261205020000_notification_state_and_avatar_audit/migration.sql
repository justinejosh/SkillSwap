ALTER TABLE `AdminAudit`
  ADD COLUMN `subjectUserId` VARCHAR(191) NULL,
  ADD INDEX `AdminAudit_subjectUserId_action_createdAt_idx` (`subjectUserId`, `action`, `createdAt`);

CREATE TABLE `NotificationState` (
  `userId` VARCHAR(191) NOT NULL,
  `eventId` VARCHAR(191) NOT NULL,
  `readAt` DATETIME(3) NULL,
  `dismissedAt` DATETIME(3) NULL,
  PRIMARY KEY (`userId`, `eventId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
