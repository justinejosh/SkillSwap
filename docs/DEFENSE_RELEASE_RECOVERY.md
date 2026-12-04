# Defense release recovery

Local candidate only. No remote branch integration, hosted database access, publication or deployment is authorized by this work.

## Source and preservation

- Audited baseline: `048e104`; audited incoming revision: `ec5fe31`; original assessment baseline: `b88637b`.
- Original assessment changes are preserved in `C:/KNOXITE/recovery-backups/defense-20261204`: binary patch, exact copies of all ten files and a SHA-256/status manifest. No credentials or database settings were copied into the repository.
- `defense-recovery-baseline-20261204` is the local rollback tag. Only `integration/defense-release` is changed.

## Recovered policy

Legitimate repeated exchanges remain allowed, including identical skill combinations and reversed participant orientation. Pending/active duplicate protection, institutional eligibility, reciprocal skills, versioned bilateral consent, participant confirmations, reviews and retained history remain enforced.

WRMR, partner-balanced aggregation, academic proximity, outcome eligibility and leaderboard ranking services are unchanged. Missing factors stay unavailable. Two distinct completed partners are a leaderboard requirement, not a matching prerequisite. Repeat volume does not add partner weight; new outcomes may change that partner’s own mean. This mitigates leaderboard boosting and does not prove independent learning or eliminate collusion.

## KnoxHub contract and release order

- `GET /api/matches/hub` returns the legacy array.
- `GET /api/matches/hub?format=discovery-v1` returns `{ listings, skillTrends }`.
- Unknown formats return 422. The new client accepts both shapes.
- Nonreciprocal marketplace listings have null `matchScore`; WRMR is calculated only for reciprocal listings. The versioned response uses null `matchDetails`. The legacy array preserves a descriptive, nonscoring details object because the deployed card dereferences its fields.
- Supply/demand means eligible skill listings, not certified or available mentors. Discovery filters do not implement server-enforced privacy.

Deploy the recovered backend first, with Advanced access disabled; then deploy the new frontend. The backend supports explicit legacy timestamps and the legacy hub array. The new frontend requires the completed-now backend contract. Do not deploy frontend first against the old backend.

## Session declaration contract

`POST /api/swaps/:id/log-session` accepts exactly one of:

```json
{ "sessionNumber": 1, "completedNow": true }
```

```json
{ "sessionNumber": 1, "completedAt": "2030-04-10T10:15:00+08:00" }
```

False/invalid completedNow values, both modes together, missing timestamps, invalid dates, future times and times before final agreement approval are rejected. Unknown body fields remain rejected. The completed-now timestamp is generated after the swap lock and server authorization/eligibility checks, using the server clock. The existing confirmedAt is the server submission record; actualCompletedAt is the completion declaration. Neither independently proves physical participation.

Requests retain transactional participant checks, sequential session numbering, agreed count limits and idempotency. Concurrent duplicate acknowledgements create one record and increment once. Both students confirm independently. Scheduling stays optional and historical calendar records remain accessible. The UI respects server eligibility, refreshes after rejected submissions and offers earlier reporting as an optional choice.

## Assessment availability and content review

`ADVANCED_ASSESSMENTS_ENABLED=false` is the default. Invalid flag values fail configuration loading. The restriction applies to availability, new starts, pinned-question reads, submissions and profile prompts. It does not depend on hiding buttons.

Version retirement was inspected: it only closes new starts and intentionally permits existing pinned attempts. It therefore cannot implement the broader temporary restriction by itself. No versions, items, attempts, results, validation metadata or tiers are retired/deleted by this recovery.

While Advanced is disabled, in-progress attempts are retained unchanged, questions are withheld and submissions return 409. Original deadlines continue; no cooldown/start count is reset. Historical graded results and earned Verified tiers remain readable. After legitimate academic review and authorization, operators can enable the explicit flag. An unexpired pinned attempt may then resume; expired attempts remain subject to existing expiry/retake policy. Published/validated bank checks and Basic-pass prerequisites continue to apply. Before enabling, inventory and academically authorize every reachable version, including versions pinned by unexpired attempts even if retired. Reviewing only the newest published bank does not authorize older pinned content. Keep the flag disabled if those versions remain unreviewed. Enabling a flag is not academic approval.

Basic functionality remains enabled under the existing publication checks. Genuine subject-expert review and student-facing publication authorization for Basic content remain separate release requirements. Software-fixture validation is not academic review. Synthetic banks and tests remain local, labelled and excluded from Git; they must not be transferred to hosted student databases.

Student-facing formatting removes recognized authored skill/level/question prefixes for display only. Stored prompts/IDs, answer references, grading, deadlines and retake policy are unchanged. Advanced history and Not Assessed/Amateur/Verified distinctions remain visible. The timer adds blue/amber/red presentation without changing its deadline.

## Validation and rollback

Validation results are recorded in the final recovery report. Diagnostic runs may stop early to identify defects; final applicable suites must run without fail-fast limits or added skips. A blocked prerequisite is unverified, never passed.

No schema migration is introduced by this recovery. Existing schema-readiness and migration-preservation checks still apply before any future hosted release. Render/Vercel configuration and academic-content authorization require operator review and separate approval.

Rollback sequence: restore the prior frontend build first while retaining the recovered backward-compatible backend. A backend rollback must retain the server-side Advanced restriction; older builds ignore the new flag and are not a safe fallback while unreviewed Advanced banks remain published. If no previously validated gated backend build exists, stop the rollout and use an approved maintenance procedure rather than re-exposing questions. Keep Advanced disabled. Preserve all database records and migrations; do not run a destructive down-migration. Locally, keep the integration checkpoints and baseline tag; do not reset the original assessment worktree. Any history reconciliation requires evidence and separate authorization.

## Local infrastructure corrections

Fresh sandbox setup now uses the repository's existing release migration chain rather than the incomplete historical bootstrap. Existing nonempty targets are compared read-only against the release schema and are not silently upgraded. Synthetic registration supplies its draft notice consent and canonical preset keys. Branch exceptions are limited to `integration/defense-release` in the dedicated `SkillSwap-Integration` worktree; database topology, ownership and signed-instance checks remain enforced.

The Prisma client readiness check accounts for generated alignment and relocation of model-level directives, preserving quoted defaults and version/model checks. This prevents needless Windows engine-DLL replacement for a semantically matching schema.

The only dependency change is a development-only override of `@tailwindcss/oxide`'s vulnerable `tar` dependency to 8.1.1, compatible with the existing Node 22 validation environment. Application dependencies and WRMR services were not upgraded.

A failed initial synthetic namespace is retained for diagnosis, with no student records and no reset. Validation uses a separately owned `recovery-3` namespace under the private backup directory; original sandbox settings and selection are untouched.

## Guarded validation details

The final selected sandbox scenarios exercise the complete Basic/Advanced implementation on rollback-isolated app instances, both Advanced access configurations, unexpired local answer draft restoration, authoritative deadlines, immutable historical tiers/results and the real multi-partner exchange/WRMR lifecycle. The persistent validation API remains Advanced-disabled. No private flag or question bank is copied to a hosted environment.

Temporary Advanced restriction preserves unexpired answer-ID drafts without rendering them or overwriting them with the withheld question collection. Expiry and logout still clear drafts normally. The UI's completion-time input has a concise accessible name and separate help text; restriction notices are distinct from loading status.

Browser fixture updates distinguish genuine mobile conversation selection (which is user activity) from polling and reload (which must not renew idle time). Both renewal and non-renewal are asserted. Historical decorative-background assertions now check the approved flat theme, no animation, readable content and no overflow.

Remaining authorization: real student-facing Basic banks require genuine academic content review/publication authorization. New Advanced starts remain closed until equivalent review and explicit authorization. Local automated software validation does not supply either approval. Hosted configuration/schema state, external delivery/provider credentials and real-device/network performance are not verified by these isolated tests.
