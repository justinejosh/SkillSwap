ALTER TABLE `Swap`
  ADD COLUMN `sessionProposedById` VARCHAR(191) NULL,
  ADD COLUMN `sessionProposedAt` DATETIME(3) NULL;
