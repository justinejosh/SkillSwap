# Knoxite defense release recovery and validation

Prepared 4 December 2026, Asia/Manila. This report describes the local recovery candidate in `C:/KNOXITE/SkillSwap-Integration` on `integration/defense-release`. Remote integration and deployment remain unauthorized.

The local candidate is ready for review. Real student release remains blocked by academic-content authorization and the hosted release checks below.

The recovery restores legitimate repeat exchanges, backward-compatible discovery, truthful session declarations and assessment availability controls while retaining the approved UI direction. Local software validation does not provide academic approval for student-facing assessment content. Basic content authorization and hosted release checks remain release gates; Advanced assessments default to disabled.

## Repository and preservation

| Reference | Revision or result |
| --- | --- |
| Audited integration baseline | `048e104` |
| Integrated audited groupmate source | `ec5fe31` |
| Original assessment development baseline | `b88637b` |
| Final repository status evidence | `repository-final.json` in the validation evidence directory records the final report checkpoint, branch and clean integration status |
| Baseline recovery tag | `defense-recovery-baseline-20261204` |
| Local merge checkpoint | `8ac1d2b` |
| Exchange, session and assessment recovery checkpoint | `d113b67` |
| Legacy deployed-client compatibility checkpoint | `e73cd23` |
| UI and regression reconciliation checkpoint | `50de539` |
| Narrow-screen tracking header checkpoint | `87f81b6` |
| Final application source snapshot | `87f81b6` |
| Targeted navigation-test budgets | `75e848a`, `3223098`, `ef05357`; application behavior and global timeouts unchanged |

Read-only GitHub branch checks on 4 December still found `dev-justine` at `048e104` and `ui-chaxxie` at `ec5fe31`. No newer unaudited source was incorporated. No branch was pushed, no shared branch was changed, and no hosted database or deployment was accessed.

The original `C:/KNOXITE/SkillSwap` workspace remains on `feat/assessment-ui` at `b88637b`. Its nine modified files and untracked question-formatting utility are preserved. Exact copies, a binary patch and the original branch/status/SHA-256 manifest are under `C:/KNOXITE/recovery-backups/defense-20261204`. Final preservation verification confirms all ten file hashes, HEAD, branch and complete porcelain status match that manifest; `original-preservation-final.json` records the result.

The overlapping assessment page and tests were reconciled manually in the integration workspace. The formatter was copied from the original work without changing stored assessment content. No reset, stash, branch switch, cleanup or edit was performed in the original workspace.

## Findings and recovery

Historical CI #24 reported 450 browser passes and 24 failures; #26 reported 386 passes and 88 failures; #28 reported 326 passes and 148 failures. Those are browser executions across projects, not counts of distinct product defects. Compilation and 265 passing unit tests in #28 did not establish release readiness.

The incoming revision changed 27 files relative to `048e104`, including the KnoxHub discovery object, supply/demand component, completed-skill suppression, exact-pair repeat ban, compact cards and metric explanations, agreement navigation and session confirmation. The incoming redesign was integrated locally, then corrected within that visual direction.

| Finding | Cause and resulting behavior |
| --- | --- |
| Two backend integration failures reading undefined `matchScore` | Completed-partner suppression removed the expected reciprocal candidate. Removed `buildCompletedSkillsByPeer` suppression; active reciprocal skills remain discoverable after completion. This was a candidate-policy failure rather than a WRMR arithmetic defect. |
| Expected request 201 but received 409 | `completedSameSkills` imposed an unauthorized permanent exact-pair restriction. Removed it while retaining pending/active duplicate protection and eligibility checks. |
| Hub client incompatibility | Incoming object response replaced the deployed array contract. Default hub response remains an array; explicit `format=discovery-v1` supplies the new object. |
| Artificial completion time | Device time minus two minutes could predate approval and fabricated an earlier declaration. Explicit completed-now processing now uses the server clock after validation. |
| Assessment presentation and availability | Reconciled original formatting, progress, deadlines, tiers/history and draft behavior; added a reversible, default-closed server policy for Advanced content. |
| Lost methodology explanations | Restored concise partner-balanced metric, missing-evidence and leaderboard-eligibility explanations, including server reasons. |
| Browser failures after UI changes | Repaired functional defects and reconciled approved labels, semantics, discovery interactions and route fixtures. Mobile private-message checks now select a conversation before exercising expiry. |
| Test environment failures | Corrected narrowly guarded integration branch support, empty synthetic schema bootstrap, seed consent/catalog contracts and unnecessary Prisma DLL regeneration. |

The file-group classification and historical counts are in `DEFENSE_REGRESSION_MATRIX.md`: functional, security/data integrity, API contract, approved presentation, unsupported policy and environment issues are distinguished. Renamed controls alone are not evidence of an authentication bypass. Security assertions still exercise the behavior after reaching the intended UI.

### Retained UI improvements

The incoming blue, white and slate identity, compact surfaces, landing/authentication presentation, dashboard, KnoxHub supply/demand and filters, student and skill cards, My Skills, assessment styling, profiles, notifications, forum/reporting, admin workspaces, leaderboards and agreement/tracking layouts remain integrated. Chat-first navigation and simplified confirmation are retained. No broad redesign rollback was used to obtain passing selectors.

Recovered details include semantic match-card articles and native skill expansion, keyboard-accessible actions, truthful hub error/retry states, narrow-screen account controls, gender editing, department evidence or explicit unavailability, Verified scope explanations, distinct reciprocal/unranked/marketplace presentation, and readable completion-time labels. Light/dark and 320px layouts are exercised by the applicable browser cases; this is not a physical-device performance certification.

### Repeat policy and methodology

Students may repeat the same partner/skill combination, reverse requester orientation, reuse part of an earlier combination or select different skills. Active/pending duplicates remain rejected. Unvalidated historical records are retained without becoming reliable metric evidence. Withdrawal and cancellation retain their original behavior.

The implementations of `wrmr.ts`, `userMetrics.ts`, `academicProximity.ts` and `leaderboards.ts` are unchanged from `048e104`:

`S = 100 * [0.50 * (AR / 5) + 0.30 * CR + 0.20 * P]`.

AR averages each eligible partner's validated rating mean equally. CR averages each eligible concluded-exchange partner's completion rate equally, preserving existing cancellation and integrity rules. Academic proximity remains 1.00, 0.80, 0.60 or 0.40 for the established department/year combinations; insufficient evidence remains unavailable. Reciprocal compatibility precedes scoring, and eligible unranked candidates remain present. Assessment tiers do not affect WRMR.

Leaderboard eligibility still requires at least two distinct completed partners. Most Active remains primarily distinct completed partners, then partner-balanced completion rate and existing deterministic ties. Repeat volume does not increase that partner's relative weight; new outcomes can change that partner's mean. The wording accurately says this mitigates leaderboard boosting.

### KnoxHub compatibility

- `GET /api/matches/hub`: legacy array, including descriptive nonscoring `matchDetails` needed by the deployed card's unconditional field reads.
- `GET /api/matches/hub?format=discovery-v1`: `{ listings, skillTrends }`; the new frontend requests this and accepts either shape.
- Unsupported formats return 422.
- Nonreciprocal listings receive null `matchScore`. Their versioned details are null; no WRMR calculation is performed for them. Legacy descriptive details do not supply a compatibility score.
- General browsing is labelled Marketplace listing, reciprocal candidates without evidence are Unranked, and scored reciprocal recommendations remain a separate group.
- Request creation still validates reciprocal active skills on the server. Client filtering is not represented as a privacy boundary.
- Supply/demand describes eligible teaching/wanted skill listings, without implying academically assessed or professionally certified mentors.

## Session integrity

`POST /api/swaps/:id/log-session` accepts exactly one mode:

```json
{ "sessionNumber": 1, "completedNow": true }
```

```json
{ "sessionNumber": 1, "completedAt": "2030-04-10T10:15:00+08:00" }
```

The historical example illustrates syntax only; a future value is rejected at runtime. Missing mode, false/invalid completedNow, both fields together, unknown fields, invalid or timezone-less timestamps, future times and times before final agreement approval are rejected. Legacy explicit timestamps retain their meaning and temporal validation. An older frontend that fabricates a time before final approval will correctly remain rejected until its frontend update; backend-first compatibility does not make invalid old requests valid.

Completed-now generates `new Date()` after acquiring the swap lock and checking participant authorization, validated bilateral agreement, sequence, count limit and current eligibility. Device clock skew cannot change this generated timestamp. `actualCompletedAt` records the completion declaration; `confirmedAt` remains the server submission audit time. Neither proves physical participation.

Each participant confirms independently. Prior confirmation returns the existing swap without another increment; concurrent duplicates are covered. Reviews still require both participants' agreed sessions, correct ownership and duplicate-review protection. Agreement versioning, stale approvals, explicit terms and closed-state protections remain enforced.

The normal dialog explicitly declares completion now. An optional earlier-time input converts a deliberately entered local datetime into an explicit ISO timestamp. The button follows the server's `confirmationEligibility.eligible` and reason; rejected submissions show a truthful error and reload state. Calendar entries remain optional, existing schedules/history remain accessible, and cancellation is independent of session-confirmation eligibility.

API and browser coverage includes immediate post-approval confirmation, both modes, skew, timestamp validation, scheduled/unscheduled exchanges, unauthorized participants, sequence/limit checks, stale eligibility, duplicate/concurrent requests, independent confirmation, reviews and final completion.

## Assessment recovery and availability

The shared formatter removes recognized internal skill-level-question prefixes for presentation only. Sequential numbering, technical colons, stored identifiers, options, answer references and grading records remain intact. The timer uses blue, amber and red states while retaining the authoritative deadline and duration. Answered progress, accessible selection, wrapping, learning outcomes and a single clear synthetic-content warning are preserved.

Not Assessed, Amateur and Verified remain distinct. Advanced/Basic level, version, threshold, score and history remain accurate; an existing Verified result is not downgraded. Basic progression and secure server grading remain implemented.

`ADVANCED_ASSESSMENTS_ENABLED=false` is the default, with strict true/false configuration parsing. It gates new/resumed starts, in-progress question reads, submissions and profile prompts on the server. Existing retirement was reviewed: it closes new starts but intentionally permits pinned attempts, so it cannot enforce this broader restriction alone.

When disabled, existing in-progress Advanced attempts are retained, questions are withheld, and submissions return 409. No attempt, bank, validation metadata, result or tier is deleted or downgraded. Original deadlines continue; the restriction does not pause timers or reset retake allowances. Unexpired tab-local answer-ID drafts are retained without rendering answers or overwriting them with an empty question set. Normal expiry and logout cleanup still apply. Historical graded results and earned Verified tiers remain readable.

After genuine academic review and explicit authorization, operators may enable the flag on a validated backend. Unexpired pinned attempts can resume; expired attempts follow the existing expiry/retake policy. Publication/validation checks and Basic prerequisites still apply. Before re-enabling, inventory and authorize every reachable exact version, including retired versions pinned by unexpired attempts. Approval of only the newest published bank does not authorize older pinned questions. Keep the flag disabled while any reachable version lacks review. No content bank was published to a hosted service by this work.

Basic question banks also require genuine subject-expert review and publication authorization before real student use, including exact versions reachable through existing pinned attempts. Administrative fixture validation is not academic approval. The synthetic banks used for local QA are clearly identified and excluded from Git; they must not be copied to hosted student-facing databases.

## Validation results

Evidence directory: `C:/KNOXITE/recovery-backups/defense-20261204/validation`. Reviewed visual captures are retained there as `tracking-completion-320px.png` and `assessment-light-1280px.png`.

| Check | Result | Evidence |
| --- | --- | --- |
| Backend unit suite | 271 passed, 0 failed, 0 skipped | `backend-unit-final.log` |
| Full disposable integration suite | 13 files; 89 passed, 0 failed, 0 skipped | `backend-integration-final.log` |
| Backend TypeScript | Passed | `backend-typecheck-final.log` |
| Backend compilation | Passed | `backend-build.log` |
| Frontend TypeScript | Passed | `frontend-typecheck-final.log` |
| Frontend production build | Passed; large-chunk warning | `frontend-build-final.log` |
| Complete desktop browser project | 245 passed, 0 failed, 0 skipped | `frontend-desktop-validated.log`, `frontend-desktop-validated.json` |
| Complete mobile browser project | 245 passed, 0 failed, 0 skipped | Mobile project in `frontend-validated.json` |
| Latest complete browser projects total | 490 passed, 0 failed, 0 skipped, 0 flaky | `frontend-validation-summary.json`; project reports above |
| Guarded synthetic sandbox | 4 passed, 0 failed, 0 skipped | `sandbox-release.log`, `sandbox-release.json` |
| Backend full dependency audit | 0 reported vulnerabilities | `backend-audit-final.json` |
| Frontend full dependency audit | 0 reported vulnerabilities | `frontend-full-audit-final.json` |
| Frontend production dependency audit | 0 reported vulnerabilities | `frontend-production-audit-final.json` |
| Protected methodology/schema diff | No changes from `048e104` | Git comparison and `protected-methodology.json` |
| Whitespace | Passed | `git diff --check 048e104 HEAD` |
| Original workspace | HEAD, branch, status and ten hashes match backup | `manifest.json` comparison |

The full integration runner reached every file, including the initially failed API tests and authentication, recovery, migration and data-preservation suites. Each file used a separate owned disposable Docker MySQL target. No hosted or original sandbox database was substituted.

The 13 integration files were academic-options, api, four-blockers, google-auth, google-migration, integrity, migration, moderation-evidence, password-recovery, peer-evaluations, student-flow, student-suspensions and suspension-recovery.

Final desktop repetition used `npx playwright test --project=desktop --reporter=list,json`; mobile is the complete mobile project in the frozen-source sweep. Output directories were moved only to the private evidence directory; test selection, projects, fixtures, assertions and global timeout policy stayed unchanged.

Reproduction uses `npm run typecheck`, `npm run build`, `npm test` and `npm run test:integration` from the backend directory, and `npm run typecheck`, `npm run build`, `npx playwright test --reporter=list,json` from the integration root. Integration tests require the guarded disposable Docker runner. Selected sandbox execution uses `playwright.sandbox.config.ts` with the private owned runtime selected through LOCALAPPDATA; it must not be redirected to an existing or hosted database.

The four selected sandbox scenarios exercised real Basic/Advanced APIs and browser progression at 1280px and 390px, enabled/disabled Advanced policies, draft/deadline recovery, retirement/inactive histories/canonical identity, and the multi-partner WRMR lifecycle with reciprocal requests, confirmations, reviews, repeat exchanges and leaderboard eligibility. Assessment fixtures run through rollback-isolated instances with before/after preservation checks. The persistent validation API stays Advanced-disabled.

Diagnostic results are retained separately: the earlier complete browser run had 472 passes and 12 failures, subsequently repaired; the interrupted release run stopped after test 284 without a final report. The resumed sweep finished with 485 passes and five shared-budget timeouts across four long navigation scenarios. That already-running process retained its original compiled definitions, so timing changes required a fresh run. These diagnostics are not presented as the final passing suite. The next frozen-source sweep reached all 490 tests: 489 passed, and one desktop suspension case was interrupted by an approximately 1.3-hour environment pause. All 245 mobile cases passed. The complete desktop project was then repeated with unchanged application code/assertions: all 245 passed. Final browser totals therefore use the latest complete project results, 245 desktop plus 245 mobile, rather than claiming the interrupted combined sweep was clean. All raw reports are retained. No failing scenario was skipped or meaningful security assertion removed.

On the resumed Windows run, individual successful document loads took roughly 1.4–2.1 seconds. The two sixteen-navigation theme-history cases exhausted their shared 30-second test budget at final Forward; their specific budgets are now 45 seconds. The twenty-four-navigation responsive-polish case receives 60 seconds. The twelve-navigation workspace review with six captures receives 45 seconds. These four long scenarios retain every assertion and are covered by fresh full-suite validation; global timeouts, assertion retries and application deadlines are unchanged.

### Local test infrastructure and retained data

Validation used Node 22.19.0, npm 10.9.3, Prisma 6.19.3, local MySQL 8.4 and installed Playwright browsers on Windows. The only dependency adjustment is the justified development transitive `tar` override to 8.1.1 under `@tailwindcss/oxide`.

Branch exceptions are limited to `integration/defense-release` in the dedicated `SkillSwap-Integration` directory. Loopback/random test ports, disposable database naming, signed sandbox ownership and environment manifests remain enforced. Fresh empty synthetic instances use the existing release migration chain; nonempty schemas are compared read-only and never silently upgraded/reset. The Prisma readiness fix recognizes generated whitespace and model-directive relocation without ignoring quoted defaults or client-version/model checks.

Private synthetic runtime settings are outside the source repository under the backup directory. The first partial `recovery-2` setup is retained for diagnosis with no student records. Successful validation uses separately owned `recovery-3` data and synthetic accounts. Original sandbox settings, selected environment, credentials and existing student records were not changed. No credentials are included in this report. At final cleanup Docker Desktop was already offline and no owned API/frontend process remained. The guarded stop command refused to operate with the daemon unavailable; no database was changed. Volumes/private settings remain retained for an authorized future restart.

### Unexecuted or externally unverified checks

- The complete collection of other sandbox suites, persistent prepared-bank/demo workflows and external OAuth/production suites was not run. Some require additional reviewed banks, separate dev-only helper policy, operator configuration or provider credentials; four relevant guarded scenarios passed.
- Production-browser preview requires a separate HTTPS fixture target: the production runtime correctly rejects the loopback HTTP API used by the current browser mocks. No production guard was bypassed. The final complete suite uses the normal development-server configuration.
- Hosted Render/Vercel configuration, schema state, email delivery and actual Google provider behavior remain unverified. Local provider mocks and backend security tests do not establish external account readiness.
- Remote CI has not been rerun because no changes were pushed. Historical failed workflow #28 is not replaced by a local result.
- Linux hosting parity, physical devices, network quality, load and production performance were not certified. The approximately 1.26 MB minified frontend JavaScript bundle produces a nonblocking size warning.

## Release gates and proposed deployment

This is a locally recovered candidate, not authorization for a real student release. Resolve genuine Basic academic-content review/publication approval, keep Advanced disabled pending its own approval, and complete the existing institution, registration-notice, sender/domain, Google and production session-policy approvals. The supplied deployment worksheet contains deliberate unapproved placeholders and is not a ready-to-load environment file.

No schema change or migration was introduced relative to `048e104`. A hosted database may still need existing repository release migrations if it is behind; its actual state was not accessed. An authorized operator must verify the approved schema/restore procedure before release. Do not run a blanket migration/reset against an unknown database.

With separate authorization, use this sequence:

1. Review the final local diff/checkpoints, approve genuine assessment content and confirm hosted backup/restore and schema readiness. Keep `ADVANCED_ASSESSMENTS_ENABLED=false`.
2. Configure the Render backend with approved database secrets, JWT/session policy, exact application CORS origin, institutional/campus eligibility, verification, consent and provider settings. Do not copy synthetic/local-pilot variables. Preserve strict startup checks.
3. Deploy the recovered backend first. Smoke-test the legacy hub array and discovery-v1 object, explicit historical and completed-now contracts, participant/security checks and disabled Advanced reads/submissions.
4. Deploy the Vercel frontend with the correct `VITE_API_BASE_URL`. Verify real authentication/recovery, reciprocal and general discovery, bilateral agreement, optional scheduling, independent confirmations and truthful assessment availability.
5. Rerun hosted CI and authorized smoke checks before declaring a release available. Re-enable Advanced only through a separate academically approved change.

Rollback the frontend first while retaining the recovered compatible backend. Do not blindly return to an older backend that ignores the Advanced gate while unreviewed banks remain published. If a validated gated backend fallback is unavailable, stop rollout and use an approved maintenance procedure. Preserve all histories and migration records; do not down-migrate destructively or reset student data. Local checkpoints and the baseline tag remain available without touching the original development workspace.

## Changed file inventory

The inventory below covers the net integration delta from `048e104`, including retained incoming UI and recovery changes. `A` means added; `M` means modified. The report itself is added after the executable source checkpoint. The 320px tracking-header adjustment was made before its affected scenarios ran in the full browser suite, and its resulting 320px screenshot was inspected for readability.

```text
A  C:\KNOXITE\SkillSwap-Integration\docs\DEFENSE_REGRESSION_MATRIX.md
A  C:\KNOXITE\SkillSwap-Integration\docs\DEFENSE_RELEASE_RECOVERY.md
M  C:\KNOXITE\SkillSwap-Integration\docs\SANDBOX_ASSESSMENT_AVAILABILITY.md
M  C:\KNOXITE\SkillSwap-Integration\docs\deployment\backend.env.example
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\.env.example
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\app.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\development\assessmentDemo.cjs
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\development\fourBlockersEnvironment.cjs
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\development\sandbox.cjs
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\development\seed.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\lib\config.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\routes\assessments.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\routes\matches.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\routes\profile.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\routes\swaps.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\scripts\ensure-prisma-client.cjs
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\services\assessmentService.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\assessment-demo.test.ts
A  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\defense-availability.test.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\integration\api.test.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\integration\student-flow.test.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\prisma-readiness.test.ts
M  C:\KNOXITE\SkillSwap-Integration\knoxite-backend\tests\skill-catalog.test.ts
M  C:\KNOXITE\SkillSwap-Integration\package-lock.json
M  C:\KNOXITE\SkillSwap-Integration\package.json
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\ExchangeSummary.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\GoogleSignIn.tsx
A  C:\KNOXITE\SkillSwap-Integration\src\app\components\HelpGuideDialog.tsx
A  C:\KNOXITE\SkillSwap-Integration\src\app\components\KnoxHubSupplyDemand.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\MatchCard.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\MatchResults.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\MetricPolicyNotice.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\admin\AdminShell.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\admin\AdminWorkspaces.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\components\admin\PeerEvaluations.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\lib\assessmentDraft.ts
A  C:\KNOXITE\SkillSwap-Integration\src\app\lib\assessmentQuestionText.ts
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\AchievementsPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\AdminDashboardPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\AssessmentPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\CommunityForumPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\DashboardPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\KnoxHubPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\LeaderboardPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\LoginPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\MySkillsPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\NotificationPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\PreviewPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\ProfilePage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\PublicProfilePage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\ReportUserPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\SignupPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\SwapAgreementPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\pages\SwapDetailsPage.tsx
M  C:\KNOXITE\SkillSwap-Integration\src\app\utils\useOnboardingTour.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\account-recovery.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\admin-console.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\assessment-recovery.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\dashboard-phase-and-reports.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\flexible-sessions.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\google-auth.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\loading-skeletons.spec.ts
A  C:\KNOXITE\SkillSwap-Integration\tests\browser\marketplace-contract.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\preset-skills.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\session-navigation.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\session-security.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\session-timeouts.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\student-ui.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\surface-scheduling.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\browser\workflows.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\assessment-activation.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\assessment-isolation.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\assessment-recovery.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\persistent-assessments.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\preset-catalog.spec.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\state.ts
M  C:\KNOXITE\SkillSwap-Integration\tests\sandbox\wrmr-lifecycle.spec.ts
A  C:\KNOXITE\SkillSwap-Integration\docs\DEFENSE_RELEASE_VALIDATION_REPORT.md
```
