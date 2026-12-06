-- Older cancellations have no classification row and keep their existing metric treatment.
CREATE TABLE `AccountDeletion` (
    `userId` VARCHAR(191) NOT NULL,
    `deletedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `policyReference` VARCHAR(191) NOT NULL,
    PRIMARY KEY (`userId`),
    CONSTRAINT `AccountDeletion_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `IdentityRestriction` (
    `userId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `keyId` CHAR(64) NOT NULL,
    `retainedAfterFinding` BOOLEAN NOT NULL DEFAULT false,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`userId`, `kind`),
    INDEX `IdentityRestriction_kind_fingerprint_expiresAt_idx` (`kind`, `fingerprint`, `expiresAt`),
    INDEX `IdentityRestriction_expiresAt_idx` (`expiresAt`),
    CONSTRAINT `IdentityRestriction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SwapCancellation` (
    `swapId` VARCHAR(191) NOT NULL,
    `classification` VARCHAR(32) NOT NULL,
    `reportId` VARCHAR(191) NULL,
    `requesterEligible` BOOLEAN NOT NULL,
    `receiverEligible` BOOLEAN NOT NULL,
    `outcome` VARCHAR(32) NULL,
    PRIMARY KEY (`swapId`),
    UNIQUE INDEX `SwapCancellation_reportId_key` (`reportId`),
    CONSTRAINT `SwapCancellation_swapId_fkey` FOREIGN KEY (`swapId`) REFERENCES `Swap`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `SwapCancellation_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `UserReport`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
