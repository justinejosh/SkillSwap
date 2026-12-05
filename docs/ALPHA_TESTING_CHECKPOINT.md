# Knoxite alpha testing checkpoint

The local work starts at `999f746` on `integration/defense-release`. Phase A is `342dad1`, Phase B is `63f2475`, and Phase C is `f8c21f3`. The commit containing this report adds the inbox, moderation, and exchange-workflow changes. Hosted services and student records were outside the validation scope.

## Behavior and local evidence

| Finding | Correction and evidence |
| --- | --- |
| Cancellation | Cancellation now records its actor in the same transaction as the existing timestamp and history update. Only the other participant receives a stable event after commit. Pending request withdrawal remains a requester-only operation. Existing cancellation records without an actor do not generate guessed notifications. |
| Onboarding | The old completion key was shared by all browser accounts. Completion and dismissal now use the verified student ID and tour version. Help offers replay and a concise tutorial covering reciprocal matches through bilateral peer review. The shared-browser, replay, keyboard and touch regressions were exercised in Linux Chromium. |
| Session and storage | Browser navigation measurements saw one verified-profile request and one session-policy request on Dashboard initialization. The examined Dashboard → My Skills → Profile navigation made two page-data reads and no repeat guard checks until reload. Existing token persistence supports cross-tab logout and replacement. Server-side checks still authorize identity, roles and revocation. Assessment drafts remain tab-local and bound to student, attempt and deadline. Theme and sound preferences use the account identity, Chat drafts use the exchange, and notification history changes use the server. |
| Chat | Persisted messages show Sent. A recipient acknowledgment can move the message to Delivered, then Seen when the correct conversation is visible, focused and near its latest messages. The server restricts writes to the recipient and batches them using a conversation watermark. Existing messages keep unknown receipt timestamps until a real acknowledgment. Date separators use Asia/Manila and server timestamps. Existing scrolling, multiline drafts, moderation and safe links were exercised. |
| Google and verification | OLFU Google guidance is one line, with troubleshooting attached to the relevant errors. Registration and password-authenticated unverified sign-in use a shared verification dialog. The initial send claim is based on the server response. Resend keeps generic account-enumeration-safe feedback and respects Retry-After. The Gmail link carries no address, token or credentials. |
| Inbox and sound | Chat and Notifications have separate header badges and keyboard-accessible panels. Opening, closing and switching panels made zero additional feed or summary reads in the targeted test. Notification read, unread and dismissal changes persist per recipient. Bulk dismissal applies to the snapshot the student confirmed, so new events stay visible. The sound check used a browser audio double and verified one tone for one new event. |
| Avatar and evidence | Admins can inspect lazy-loaded thumbnails and enlarged images separately from private report evidence. Removal requires reason and confirmation, rejects a changed picture, and commits removal, audit attribution and recipient notice together. Existing private report evidence still permits text-only reports. Disposable storage and MySQL exercised sanitization, access controls, auditing, rollback and retention. |
| Exchange workflow | The accepted exchange conversation is available during negotiation. Either participant may propose one shared total. A changed proposal invalidates earlier approvals and stale versions fail. Both participants must approve the exact current terms. The open approval dialog and page use the same server-backed state. Visible active pages poll at ten-second intervals, coalesce simultaneous foreground refreshes, preserve unsaved input, and provide a contextual Retry after a failure. Tracking retains independent confirmations, and the evaluation keeps the saved rating and comment visible through bilateral completion. |

The feed currently covers the 100 newest reconstructible events. The Chat menu previews up to 40 active exchanges. Notifications outside that window and historical exchanges are separate scope for acceptance. Polling provides eventual refresh while a page is active. Three closely spaced foreground events in the agreement test coalesced to one detail read. Browser checks used mocked API responses at 320, 360, 375, 390, 430, 768 and 1280 CSS pixels where applicable, with an additional effective viewport of 1910 × 896 CSS pixels for the 67% exchange-header scenario. Actual browser chrome zoom, a physical mobile keyboard, speaker output, independent browser use by two people, and hosted performance remain manual checks. The MySQL tests use two separately authenticated participants, synthetic accounts and separately owned disposable data.

The targeted Node unit run passed 21 cases. Real disposable MySQL passed 8 release-database cases, 10 moderation and evidence cases, and 9 migration and release-integrity cases. Linux Chromium ran both desktop and mobile projects, including 30 executions of timing-sensitive onboarding coverage, the approval dialog update, avatar preview focus, notification panels and sound, Chat and verification cooldown checks. Both TypeScript checks and builds passed. The frontend build still reports a bundle-size advisory. Comprehensive CI remains the release gate.

## Password and deletion decisions

The password policy still accepts a minimum of 12 characters and a maximum of 72 UTF-8 bytes. Registration, reset and password change show the same guidance. Eight characters plus mandatory character classes would reduce minimum length and add composition rules. NIST SP 800-63B-4 specifies 15 characters for a password used alone, allows eight when used as part of MFA, and prohibits mandatory composition rules. OWASP documents bcrypt's 72-byte limit. Moving toward full current guidance would require a separate policy and hashing compatibility decision. [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) · [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Self-service deletion remains blocked on an approved retention and anonymization policy. The current privacy notice describes operator-assisted handling. Restricted relationships include swaps, reviews, assessments, consent and reports, and some user-content relations cascade. Before implementing, the operator must decide which identifiers and records to remove or anonymize, which exchange and grading evidence to keep and for how long, how to handle moderation, private report evidence and backups, and how to prevent sanctions from being evaded through re-registration. Implementation then needs purpose-bound Google reauthentication, transactional session revocation and exchange closure, a revised privacy notice, and the requested destructive-action tests.

## Additive schema and deployment order

1. Obtain approval to publish to GitHub, then require comprehensive CI on the exact candidate. Identify the active Render backend and confirm the Vercel API origin before any deployment.
2. With separate database authorization, verify Railway target identity, backup and restore readiness, and exact migration history and checksums. The earlier `20261123000000_moderation_and_report_evidence` migration is present in the repository. Its hosted application status is unknown.
3. Rehearse and apply missing authorized migrations in order. This checkpoint adds `20261205000000_swap_cancellation_actor`, `20261205010000_message_receipts`, `20261205020000_notification_state_and_avatar_audit`, and `20261205030000_session_proposal`. The changes add nullable historical fields, an index and per-recipient state. Startup checks the schema and does not apply it.
4. Deploy the backend first and confirm revision, readiness, scoped API behavior and correct `completedNow` session handling before publishing the frontend. Keep `ADVANCED_ASSESSMENTS_ENABLED=false` and evidence disabled until its own activation is approved. Retest cross-account access, existing institutional Google linking, email submission, proxy attribution and same-network throttling on the verified target with operator authorization.
5. Deploy the frontend and verify the targeted student and administrator journeys with two students. Basic assessment availability is a required release gate and must be verified using the reviewed content procedure below.
6. If rollback is required, switch frontend back first so it stops requesting new endpoints, then restore the previously validated backend against the verified additive schema. Keep the schema and newly written records intact. Any data restoration or reverse migration requires an explicit operator decision.

## Private evidence activation

Use a dedicated private, unversioned Cloudflare R2 bucket. Disable public developer URLs, custom public domains and anonymous reads. Restrict the server identity to object read, write and delete for that bucket. Agree on retention length, documented privacy reference, authorized reviewers, audit review and orphan cleanup ownership. Keep lifecycle and backup policy compatible with the application-controlled retention and deletion process. [Cloudflare R2 S3 API example](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)

In Render only, configure `REPORT_EVIDENCE_S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `REPORT_EVIDENCE_S3_REGION=auto`, `REPORT_EVIDENCE_S3_BUCKET`, `REPORT_EVIDENCE_S3_ACCESS_KEY_ID`, `REPORT_EVIDENCE_S3_SECRET_ACCESS_KEY`, `REPORT_EVIDENCE_PRIVACY_REVIEW_REFERENCE` and `REPORT_EVIDENCE_RETENTION_DAYS`. Leave `REPORT_EVIDENCE_S3_FORCE_PATH_STYLE` unset unless the provider setup requires it. Confirm the dedicated account endpoint, opaque object keys, anonymous denial, retention dry run and schema readiness before approving `REPORT_EVIDENCE_ENABLED=true`. Then test student attachment, authenticated admin preview, unauthorized refusal and text-only reporting. Use the existing [evidence runbook](MODERATION_AUDIT_AND_REPORT_EVIDENCE.md) for cleanup and operational audit.

## Reviewed Basic assessment publication

The 15 local draft filenames are not sufficient evidence that their bytes match the subject-expert-approved set. The local pilot documentation and its synthetic database do not establish hosted approval. Obtain the independently reviewed files, named reviewer, qualifications, review dates, private evidence references and publication approval. Keep these files and the manifest outside source control and frontend artifacts.

The private manifest contains `apiBase` (the confirmed HTTPS URL ending in `/api`) and `banks` (one row each for all 15 canonical keys). Each row contains `key`, `sha256`, `reviewer`, `qualification`, `date` in YYYY-MM-DD format, `evidence` and `approval`. Each file is named `<key>.json` with a matching `presetKey` and the existing `basic` payload. Preserve reviewed question and answer bytes. The tool checks hashes and expected input structure. The person authorizing publication must verify the underlying attestations.

From the repository root using PowerShell 7, substitute the operator's approved paths and, later, the hash reported by dry-run.

```powershell
npm --prefix .\knoxite-backend run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
$manifest = 'C:\private\reviewed-basic\publication-manifest.json'
$reviewedSources = 'C:\private\reviewed-basic\banks'
$tool = '.\knoxite-backend\development\reviewedBasicPublication.cjs'
node $tool check-files $manifest $reviewedSources
if ($LASTEXITCODE -ne 0) { throw 'Reviewed inputs failed verification' }
```

Only after explicit hosted access and publication authorization, use a recent approved administrator session. Run the dry run first and inspect each status. Stop on ambiguous canonical IDs or conflicting versions. Obtain approval for the dry-run manifest fingerprint before apply.

```powershell
$env:KNOXITE_ASSESSMENT_ADMIN_TOKEN = Read-Host 'Administrator session token' -MaskInput
try {
    node $tool dry-run $manifest $reviewedSources
    if ($LASTEXITCODE -ne 0) { throw 'Dry run found an unresolved issue' }
    $approvedManifestSha256 = Read-Host 'Approved manifest SHA-256'
    node $tool apply $manifest $reviewedSources $approvedManifestSha256
    if ($LASTEXITCODE -ne 0) { throw 'Publication stopped. Inspect the next dry run' }
} finally {
    Remove-Item Env:KNOXITE_ASSESSMENT_ADMIN_TOKEN
}
```

Revoke the operator session after use. A per-bank failure stops further writes. A subsequent authorized dry run reconciles an already matching version and refuses competing or changed content. The disposable tests exercised import and idempotent publication of all 15 synthetic banks, including conflicting review notes, changed content and Basic-only enforcement. Before releasing, verify all 15 reviewed banks, student My Skills availability, a randomized 10-item attempt, 80% pass and Amateur outcome, failure and retake behavior, assessment history, Advanced unavailable, and exchange eligibility for a skill without a bank.
