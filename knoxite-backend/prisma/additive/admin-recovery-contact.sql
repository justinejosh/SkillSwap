CREATE TABLE `AdminRecoveryContact` (
    `userId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    PRIMARY KEY (`userId`),
    UNIQUE INDEX `AdminRecoveryContact_email_key` (`email`),
    CONSTRAINT `AdminRecoveryContact_userId_fkey` FOREIGN KEY (`userId`)
        REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
