# Basic-only assessment release

The defense configuration offers Not Assessed → Basic assessment → Amateur. Basic attempts use ten multiple-choice questions and the prepared banks have an 80% passing threshold. Deadlines, randomized selection/option order, retake limits, ownership, server grading and version snapshots retain their existing behavior. Assessments are optional for offering skills and reciprocal exchanges, and badges do not affect WRMR or leaderboards.

## Student experience and retained history

Assessment eligibility shows only the Basic card. Passing Basic reports the actual score and earned Amateur badge, with a return to My Skills. It does not open an Advanced recommendation. A previously earned Verified tier is preserved rather than downgraded. Badge explanations distinguish historical records from the highest newly obtainable tier.

`ADVANCED_ASSESSMENTS_ENABLED=false` remains the default. The backend rejects new/resumed Advanced starts, withholds restricted attempt questions/outcomes and rejects grading. Profile upgrade prompts remain suppressed. Administrative Advanced publication is also rejected while disabled; draft import, review, private inspection and retirement remain available to authenticated administrators. Historical scores, pinned versions, attempts and earned tiers are not deleted.

Restricted attempts retain their original deadlines and unexpired tab-local answer drafts. The restriction does not pause time, reset starts or grant a new attempt. Historical completed records remain readable. The retained Advanced grading path is tested only under explicitly enabled isolated configurations; current student navigation does not advertise it even in those test configurations.

Future restoration requires genuine content review and separate authorization for every reachable version, including retired versions pinned by unexpired attempts. A future frontend release must explicitly restore student entry points in addition to enabling the backend flag. Enabling a flag is not evidence of academic approval.

## Content inventory and review boundary

The preset catalog contains 80 skills. Fifteen local unreviewed authoring drafts contain 150 Basic questions and 90 inactive Advanced questions. Each Basic draft has ten questions, so an attempt uses the entire current pool in randomized order; selection does not provide different question subsets until a reviewed pool is expanded. The remaining 65 presets have no supplied bank and must not receive invented questions merely to increase coverage.

Software checks cover one correct answer, distinct choices, distinct question text after identifier removal, complete outcomes/rubrics, format, point values, pool capacity and the 10-question/80% Basic configuration. An assistant screen of the keys/wording is not qualified subject-expert review. All authoring drafts remain NOT_REVIEWED, with no fictional reviewer or approval date.

Food-safety material uses general hygiene principles rather than invented local temperature limits; campus/local requirements still need competent review. Reference checks include [WHO safer-food guidance](https://www.who.int/activities/promoting-safe-food-handling/five-key-to-safer-food/), [FIDE movement and game-ending rules](https://handbook.fide.com/chapter/E012023), [MySQL isolation documentation](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html), and [Microsoft formula/reference documentation](https://support.microsoft.com/en-us/excel/get-started/overview-of-formulas-in-excel). These sources do not constitute faculty endorsement of these banks.

The [content inventory](DEFENSE_ASSESSMENT_INVENTORY.md) records all 80 local canonical IDs, available items, per-attempt count, threshold, review/validation classification and local publication status. Private drafts, answer keys and runtime manifests remain excluded from Git. Student attempt responses expose neither correctness flags nor grading rubrics.

The recovery-3 preparation created 15 Basic versions containing 150 questions, appended 75 missing canonical catalog entries, and published no Advanced versions. A repeat reused all 15 versions and created none. Protected-record fingerprints matched before and after both runs. The existing 24 accounts, 23 offerings, 20 swaps, 26 reviews and zero assessment attempts were retained. No published Advanced version existed to retire.

Phase-one focused validation passed: 22 backend unit tests, 12 disposable-database API tests, 28 desktop/mobile browser cases and two live guarded recovery-3 Basic-only browser cases. TypeScript checks and the backend build passed; all 16 existing JavaScript draft snippets executed successfully. These are software checks, not academic content approval. Full regression validation follows the coordinated visual-parity phase.

## Authorized local Basic preparation

Use only the dedicated integration worktree, branch `integration/defense-release`, and signed recovery-3 environment: frontend 5180, API 5014, MySQL 3313, schema `knoxite_sandbox_recovery_3_dev`. Do not use the older recovery-1 instructions or switch the original worktree.

The existing helper now provides `prepare-basic` and `check-basic` for this exact integration path and Advanced-disabled profile. It retains private checkpoint, exact Docker topology/ownership, signed runtime, reserved-address, administrator-authentication and exclusive-lock checks. Other integration paths/profiles remain refused.

Preparation structurally validates all sources and existing target content before bank writes. The existing administrator catalog-initialization endpoint may append missing canonical skill rows, preserving all old IDs/names/categories and every existing student association. The normal authenticated draft → validation notes → publication endpoints prepare Basic only. Validation notes explicitly describe an administrative software-fixture check, not academic review. Matching Basic content is reused on repeat preparation; different content is refused instead of overwritten. Only owned, conspicuously synthetic published Advanced versions may be retired through the normal API after preflight; historical attempts/results are retained.

Protected-record fingerprints cover accounts, prior skills, offered/wanted associations, attempts/items, academic configuration, requests, swaps, schedules, confirmations and reviews. Only expected new canonical catalog rows and the explicitly prepared bank/version records are permitted additions. No account password, tier, result or exchange is reset.

```powershell
Set-Location 'C:\KNOXITE\SkillSwap-Integration'
$env:LOCALAPPDATA = 'C:\KNOXITE\recovery-backups\defense-20261204\synthetic-release-runtime'
node knoxite-backend/development/sandbox.cjs start
node knoxite-backend/development/sandbox.cjs check
node knoxite-backend/development/assessmentDemo.cjs prepare-basic
node knoxite-backend/development/assessmentDemo.cjs check-basic
node knoxite-backend/development/sandbox.cjs copy-password alice
```

Stop if any command fails; never fall back to another profile, setup/reset, another checkout or a hosted database. The command is an explicit local operation, not an application-startup hook. Future multilevel preparation requires its separately authorized Advanced-enabled configuration and existing developer guard.

## Genuine hosted Basic publication procedure

Hosted access and publication are not authorized by this local task. After separate approval:

1. Resolve the existing canonical skill through the administrator catalog. Do not use aliases or a fabricated UUID.
2. Prepare a private, genuinely reviewed BASIC payload: ten questions per attempt, 80% threshold, MULTIPLE_CHOICE items, one point each, distinct options and exactly one correct answer per item, sufficient curated pool, learning outcomes and existing duration policy. Keep answer keys out of public documentation and student metadata.
3. Use the administrator Assessment Questions import interface to create a DRAFT, or `POST /api/admin/assessments/versions` with an authenticated administrator. The import envelope is the bank payload, not the outer unreviewed authoring-draft envelope.
4. Obtain actual subject-expert review of keys, ambiguity, distractors, difficulty, alignment, accessibility and applicable current guidance. Retain actual reviewer identity/qualification, date and evidence privately. Current software-fixture checks cannot satisfy this step.
5. Record truthful review attribution/evidence with Record Human Validation or `POST /api/admin/assessments/versions/:id/validate` using `validationNotes`. The stored administrator actor and server timestamp identify the administrative action; they do not independently verify faculty qualification.
6. With explicit content-publication approval, confirm Publish Version or call `POST /api/admin/assessments/versions/:id/publish`. Inspect the exact skill, BASIC level, version, threshold and item pool first. Existing attempts remain pinned to their original version.
7. Verify authenticated student Basic availability, private grading-key boundaries, pass/fail results and Amateur progression. Verify Advanced publication, starts, questions and submissions remain blocked with the defense flag false.

Do not export the synthetic sandbox banks, validation notes, actors, artificial results or badges into hosted student data. Review candidates may inform a separately approved authoring process; a local demonstration must never be relabelled as expert approval.

## Thesis scope alignment

Review the manuscript's scope, assessment/tier descriptions, system diagrams, screenshots, evaluation procedure and future-work sections for the Basic-only defense scope. Describe Basic as a foundational knowledge check, not professional certification or observed practical mastery. Describe Advanced as implemented but inactive and historical Verified as retained. Preserve WRMR's weights and partner-balanced aggregation, assessment-independent eligibility and distinct-partner leaderboard policy. Synthetic software demonstrations are not empirical learning-gain evidence. The manuscript is not automatically rewritten by this implementation.
