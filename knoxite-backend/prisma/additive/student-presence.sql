ALTER TABLE `AuthSession`
  ADD COLUMN `lastPresenceAt` DATETIME(3) NULL,
  ADD INDEX `AuthSession_lastPresenceAt_idx` (`lastPresenceAt`),
  ALGORITHM=INPLACE,
  LOCK=NONE;
