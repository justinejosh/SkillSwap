ALTER TABLE `Message`
  ADD COLUMN `deliveredAt` DATETIME(3) NULL,
  ADD COLUMN `seenAt` DATETIME(3) NULL,
  ADD INDEX `Message_swapId_receiverId_createdAt_id_idx` (`swapId`, `receiverId`, `createdAt`, `id`);
