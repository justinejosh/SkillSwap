# Final local database release validation

Validated December 5, 2026 from ce1c8c11e2905d7443e7f8a496644a5436c1e437 on integration/defense-release.

The backend build passed. Five selected integration files passed against independently created MySQL 8.4 fixtures with loopback-only ephemeral ports, tmpfs database storage, and a restricted application database user. The existing runner verified fixture ownership before migrations, execution, and removal. Each suite received a fresh database. Synthetic email delivery and Google credentials were injected by the existing tests. DOTENV_CONFIG_PATH pointed to an absent temporary file and the parent DATABASE_URL pointed to unused loopback port 1. No hosted database or existing student records were accessed.

| File | Node test count including parent | Result |
| --- | ---: | --- |
| password-recovery.test.js | 7 | Passed |
| student-flow.test.js | 7 | Passed |
| google-auth.test.js | 12 | Passed |
| api.test.js | 12 | Passed |
| release-database.test.js | 5 | Passed |
| Total | 43 | 38 child cases plus 5 parent cases; zero final failures or skips |

Covered registration and email verification, purpose-bound password recovery, simultaneous reset redemption and session revocation, Google challenge/nonce/purpose/expiry/replay rules, explicit linking and concurrent identity operations, authentication limits on database login requests, bilateral Session 1/2 confirmation and duplicate delivery, authoritative server completion timestamps, recipient-isolated notifications, and concurrent chat/forum-reply submission retries. Conflicting retry payloads and cross-user reuse were rejected. MySQL row counts and participant counters verified committed effects.

Two existing fixtures failed initially because independent negative scenarios reused the same identifier beyond the production attempt ceiling. Google tests now obtain fresh challenges for independent policy/expiry/claim cases. Invalid consent/version registration cases now use separate synthetic emails. The production limits and rate-limit assertions were preserved. No application defect was confirmed and no runtime code or schema was changed.

Added release-database.test.ts to cover simultaneous requests by both participants for each of two sessions, message and comment idempotency/ownership, notification isolation, and throttled concurrent database login requests without additional sessions. Forum idempotency covers the existing reply submission contract. New top-level forum posts have no submission-ID contract in this release.

The retained final four-suite TAP log is in the Windows temporary directory as knoxite-final-db-validation.log. Password recovery passed earlier in the same validation and was not rerun after test-only changes to unrelated files. Experimental MockTimers warnings were emitted by existing tests. No completed in-memory workload simulations were rerun.

Reproduction from knoxite-backend after building:
node development/ciIntegration.cjs google-auth.test.js password-recovery.test.js api.test.js student-flow.test.js release-database.test.js

No outstanding database integration failure remains in this scope. Real Google issuer/network and real email delivery validation are outside these synthetic database tests. The validation commit containing this report is the final local release-validation SHA, available with git rev-parse HEAD. No push, merge, or deployment was performed.
