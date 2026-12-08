# Student presence

The student client reports presence every 30 seconds while an authenticated tab is visible and connected. A student is online when a valid session reported within 90 seconds. An offline row can show the last confirmed timestamp. Unavailable means the presence storage cannot be read or the record is outside student tracking.

Heartbeats update only `AuthSession.lastPresenceAt`. The middleware still checks the session, account role, suspension, and expiry. Background requests do not update `lastInteractiveAt` or extend the session. Sign-out and revocation invalidate that session's online contribution. Other sessions remain independent. Closing a tab or losing connectivity lets the presence expire. The timestamp is shared across API instances through MySQL and follows the existing session-record lifecycle.

## Additive schema review

[student-presence.sql](../knoxite-backend/prisma/additive/student-presence.sql) adds one nullable UTC timestamp and an index. The index supports the recent-presence range lookup used for the activity filter. The 12 historical migrations and their ledger are unchanged. The runtime checks for the optional column and does not execute DDL. Without the column, existing sessions still work and activity is unavailable. The separate additive SQL requires production review and authorization before execution.

1. Record the exact approved release and SQL, verify the target, and take a fresh verified backup.
2. Restore the backup into an isolated database and rehearse the additive SQL. Compare migration ledger checksums and counts before and after.
3. Check the application account can read and update the new column and that all Render instances use the same database.
4. Apply the reviewed SQL during the authorized maintenance window. Verify the nullable timestamp and its index. Deploy the tested frontend and backend through the approved process.
5. Exercise two isolated student sessions and an administrator account. Verify activity moves to Offline after expiration and that account status and session expiry are unchanged.

To roll back the application, deploy the previous build. It ignores the nullable column. Leave schema cleanup for a separately reviewed database operation.
