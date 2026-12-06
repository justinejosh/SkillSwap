-- An active hold protects an existing attachment. Released hold history stays in AdminAudit.
CREATE TABLE `ReportEvidenceHold` (
    `evidenceId` VARCHAR(191) NOT NULL,
    `revision` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(200) NOT NULL,
    `reviewAt` DATETIME(3) NOT NULL,
    `appliedById` VARCHAR(191) NOT NULL,
    `appliedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`evidenceId`),
    CONSTRAINT `ReportEvidenceHold_evidenceId_fkey` FOREIGN KEY (`evidenceId`) REFERENCES `ReportEvidence`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
