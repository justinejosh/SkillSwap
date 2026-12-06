# Account deletion and protected exchange cancellation

Apply `20261206000000_account_deletion_and_protected_cancellations` after
`20261205030000_session_proposal`. It creates three tables with foreign keys
and does not rewrite historical rows. The development schema has the same
three models. The existing shared-to-release consent and session DDL remains
separate. Verify the backup and migration history, apply the migration at the
approved target, deploy the backend, then deploy the frontend. Startup requires
the new tables even when self-service deletion is off. An older backend does
not understand protected metric decisions or registration restrictions. After
either feature creates records, keep this implementation in the rollback
target, or stop affected writes and registration while reconciling a rollback.

## Account deletion activation

Leave `ACCOUNT_DELETION_ENABLED=false` until the institutional owner approves
the retained data, access, expiration and restore procedures below. Activation
also requires `ACCOUNT_DELETION_PRIVACY_REVIEW_REFERENCE` (a non-sensitive
approval reference), `ACCOUNT_DELETION_REPORT_HOLD_DAYS` (a positive,
approved duration in days), and a separately generated
`ACCOUNT_DELETION_FINGERPRINT_KEY` (at least 32 unpredictable bytes, stored
with backend secrets). Leave the fingerprint key configured when turning off
deletion. The backend refuses startup if active holds exist under a missing or
different key. A key rotation needs a reviewed transition. The application has
no original identifiers from which to recreate old HMACs.

An authenticated student types DELETE and reconfirms a password or, for a
Google-only account, presents a fresh credential tied to a one-use challenge,
browser proof, policy, session and linked identity. Revoked or suspended
accounts cannot access the self-service screen. The owner must approve an
independent privacy request channel with identity verification for those cases.
The normal suspension policy continues to apply.

| Records | Local implementation and required policy decisions |
| --- | --- |
| Profile and authentication | Removes profile details, picture, institutional address, password, external identity, verification/recovery tokens, and all sessions. The reserved-address tombstone has an opaque existing ID and a generic name. Existing identifiers in backups, screenshots, external delivery systems and client copies require an approved operational process. |
| Skills, assessments and activity | Removes offered/wanted skills, assessment attempts and answer snapshots, student notification state and notice-board listings. Replaces authored community post and reply text while keeping thread structure. |
| Exchanges and reviews | Ends active exchanges and disposes of pending requests using existing withdrawal/decline states. Removes legacy request messages and meeting links. Request text tied to a safety case remains available to the administrator as evidence. Keeps historical exchanges, approvals, confirmations, ratings and review records to preserve partner integrity. Linked records, historic timestamps and free text remain potentially identifiable. Decide which fields require additional redaction or restricted access. |
| Chat, reports, consent and evidence | Keeps existing participant access to chat history and existing restricted report, consent, evidence and audit access. Safety evidence access through the administrator endpoint is logged. Approve which records may remain, how long they remain, who can inspect or export them, when report evidence must be held, and what redaction applies without destroying relevant evidence. Photo settings are independent. |
| Re-registration | An ordinary deleted student can register again. Pending peer reports or safety cases can create purpose-separated HMAC holds over the institutional address and linked Google subject. These are pseudonymous identifiers. Closing the last case clears a tentative hold unless an authorized finding retained it through the original expiry. A finding never extends the approved expiration automatically. Expired holds are ignored at registration. An administrator can dry-run `POST /api/admin/identity-restrictions/cleanup` with `{}` or explicitly remove up to 100 expired rows with `{ "confirm": true }`. The audit contains the administrator, timestamp and batch count. Assign cleanup ownership and cadence before activation. |
| Backups and audit | Determine approved backup retention, staff access and restore verification. After restoring a backup, reconcile outstanding deletion and restriction actions before returning service. A backup restore can resurrect identities and sessions if it predates a deletion. |

Partner balancing currently identifies distinct Knoxite accounts. If the
institution requires counting a returning student as the same partner after
re-registration, approve a separate, purpose-limited identity continuity
policy before enabling deletion. The current implementation keeps identity
fingerprints for moderation holds only. Do not describe the retained history
as legally anonymous or claim erasure of external copies.

## Safety cancellation and metric treatment

A participant can end a pending agreement or active exchange immediately from
Swap Tracking. A private report and cancellation commit together. The partner
receives the ordinary cancellation notification, with no allegation or
decision details. The administration report queue has authenticated access to
the report and paged exchange messages. Evidence access and final decisions
record the administrator and timestamp. Moderation notes stay private.
Keep the existing separate suspension process for any account sanction.

| Case | Metric eligibility |
| --- | --- |
| Standard or historical unclassified cancellation | Original bilateral agreement and verified exchange rules. |
| Account deletion | Exclude both participant outcomes. The separate cancellation row identifies the cause. |
| Safety review pending | Exclude both participant outcomes immediately while awaiting review. |
| Protected or insufficient evidence | Exclude both. Insufficient evidence makes no finding against either participant. |
| Confirmed misconduct | Exclude the affected student. The responsible student's cancellation counts if otherwise eligible. |
| Deliberately malicious report | Exclude the reported student. The reporter's cancellation counts if otherwise eligible. This requires an affirmative finding of deliberate misuse. |

Mutual cancellation and standalone administrative termination have no
established authorization flow. Neither can be selected by a student to get
a metric exemption. Adding either requires agreement on consent and audit
semantics. Existing unclassified records keep their current behavior.

Exclusions enter neither the numerator nor the denominator and generate no
rating or partner credit. Established partner balancing, WRMR weights and
leaderboard gates apply. Admin exchange-equivalent outcomes count each eligible
participant as half of an exchange, so one-sided decisions have a consistent
effect in the lifetime and monthly completion reports.

Before hosted activation, run two-student acceptance and have administrators
verify case access, evidence handling, report resolution and account deletion
with a dedicated non-production identity. Monitor pending reviews so temporary
exclusions do not become indefinite. Decide how students can safely seek help
or challenge a decision without disclosing case details to the other party.
