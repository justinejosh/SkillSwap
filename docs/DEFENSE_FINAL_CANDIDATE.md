# Final Basic-only and visual-parity candidate

Prepared 4 December 2026, Asia/Manila. Work remains local on `integration/defense-release` in `C:/KNOXITE/SkillSwap-Integration`. No GitHub publication, deployment or hosted database access was performed.

## Checkpoints and scope

The accepted recovery revision `1ae7452` is retained by the local tag `defense-pre-final-1ae7452`. Basic-only implementation and its focused validation were committed first at `11ecb06`. The subsequent visual changes were committed at `2ba76ee` and preserve that assessment configuration and the recovered exchange/security behavior. This is the final application source revision; the later report checkpoint contains documentation and a test interaction adjustment only. The final revision is the local commit containing this completed report; `git log -1 --format=fuller` identifies it without a self-referential commit hash.

Git worktree metadata still identifies the original development checkout at `b88637b` on `feat/assessment-ui`. It was not accessed or modified during these two phases. The accepted recovery report records the prior exact preservation verification of its nine modified files and one untracked utility. No reset, stash, rebase, merge, push or shared-branch update was used in this work.

Read-only remote checks still identify `dev-justine` at `048e104` and `ui-chaxxie` at `ec5fe31`. No newer unaudited changes were incorporated.

## Assessment outcome

The active progression is **Not Assessed → Basic assessment → Amateur**. Student eligibility contains one Basic card; passing reports the actual score and earned Amateur badge and offers Return to My Skills. Advanced cards, previews, upgrade actions and automatic recommendation dialogs are absent. Explanations in badges, My Skills and help distinguish the current scope from retained historical Verified results.

The default backend flag remains `ADVANCED_ASSESSMENTS_ENABLED=false`. New/resumed Advanced starts and submissions are rejected; restricted active attempts withhold questions and learning outcomes. The frontend cannot bypass this through an old attempt URL. Administrative Advanced publication is also rejected while disabled, and its Publish control is disabled using server-provided metadata. Authorized internal draft review, inspection and retirement remain available. Historical results, tier monotonicity, pinned versions, drafts and original deadlines are preserved.

Basic retains ten multiple-choice questions, 80% prepared-bank threshold, server grading, ownership, randomized order, version snapshots, deadlines, retake limits and recovery. The shared question formatter removes internal heading identifiers without changing stored identifiers or technical syntax. Retained Advanced grading is exercised with an explicitly enabled rollback-isolated configuration, without restoring ordinary student upgrade invitations.

The [80-skill inventory](DEFENSE_ASSESSMENT_INVENTORY.md) lists each local canonical ID, content capacity and status. Fifteen supported skills each have ten Basic questions and six inactive Advanced authoring questions. The other 65 skills have no supplied bank and remain usable for offers, discovery and reciprocal exchanges.

Recovery-3 now contains **15 published synthetic Basic banks and 150 Basic questions**, prepared through the normal authenticated administrator draft → validation notes → publication endpoints. There are no published Advanced versions. Preparation appended 75 missing catalog skills while preserving prior IDs and associations. A second preparation created zero versions and reused all 15. No existing Advanced publication needed retirement. All fifteen draft source fingerprints remain unchanged.

Every supplied authoring draft remains **NOT_REVIEWED**. Structural checks and an assistant screen of keys, ambiguity, distractors and scope are software review, not faculty approval. Each local published copy and its notes conspicuously identify a synthetic, unreviewed demonstration. Exactly ten Basic items per pool means attempts use the full pool in randomized order; more varied subsets require separately reviewed pool expansion. No content was invented for unsupported skills.

The preparation fingerprints proved existing accounts, prior skills, offerings, attempts/items, academic configuration, requests, swaps, schedules, confirmations and reviews unchanged. The original 24 accounts, 23 offerings, 20 swaps, 26 reviews and zero attempts survived preparation. The later authorized WRMR lifecycle test appended five labelled synthetic accounts, five offerings, six exchanges and eight reviews without resetting existing history. Final counts are 29 accounts, 28 offerings, 26 swaps, 34 reviews and zero assessment attempts. Rollback-isolated assessment tests left no shared grades, offerings or fixture accounts. Alice, Bob, Casey and Admin still exist with matching private passwords, verified email, expected roles and no suspension.

The [assessment policy and hosted publication procedure](DEFENSE_BASIC_ASSESSMENTS.md) explains actual expert review, truthful validation evidence and separately authorized Basic publication. Synthetic sandbox copies, actors, grades and validation notes must not be exported into hosted student data. No bank presently has documented subject-expert approval.

## Visual parity findings

The initial localhost:5180 source map matched the integration MatchCard source, and the backend supplied a valid signed recovery-3 identity. The discrepancy came from the recovered component's layout rather than a stale checkout. After the user's guarded Administrator shutdown, the isolated environment was restarted through the existing launcher; final source-map and signed identity checks again match this integration source. MySQL remains loopback 3313, schema `knoxite_sandbox_recovery_3_dev`, API 5014 and frontend 5180. No original sandbox was selected.

The approved reference was the audited `ec5fe31` frontend. Public pages of the supplied reference website were captured using read-only GET requests. Authenticated comparisons used an archived frontend-only copy inside ignored integration artifacts with identical synthetic API fixtures; no hosted login or database access was used. The temporary reference cache was separated after shared Vite optimization caused invalid initial comparison captures. Invalid blank captures were excluded and recaptured successfully.

Each complete reference, before and after comparison covers 37 page states at desktop 1280 and mobile 390 in light and dark themes: **148 captures per set**. Each valid set has zero page errors, blank pages, framework error overlays or document horizontal overflow. Twenty read-only reference-public captures and four additional 320px checks of collapsed/expanded Dashboard and KnoxHub cards in both themes supplement these comparisons. Captures establish inspected visual behavior for these fixtures, not a promise of pixel identity across all dynamic student data.

| Page or component group | Finding and final treatment |
|---|---|
| Landing, login, registration, password recovery/reset | Approved structures, palette, spacing and navigation retained; accessible home labels, truthful provider/delivery errors and institution/consent checks remain. Guest pages are light by default; dark-style captures exercise their CSS explicitly. |
| Dashboard, active exchanges, sidebar/account menu | Approved hierarchy and active-swap cards retained. Recovery's narrow-screen header adjustments and accessible keyboard account navigation remain. |
| Dashboard and KnoxHub match cards | Restored compact avatar/name/score/teaching/wanted labels and Show/Hide hierarchy, restrained border/shadow and blue actions. Native expansion button replaces the reference's interactive article. On mobile the visible chevron retains its accessible Show/Hide name and touch target. |
| Expanded match details | Reciprocal Learning/Teaching panels, full skill lists, rating/completion/proximity, distinct partner counts, missing/limited evidence and both actions remain inside expansion. Unranked students can still request; an accidental score never ranks a general marketplace listing. |
| KnoxHub and supply/demand | Approved cards, filters, colors and layout retained. Legacy array and discovery-v1 compatibility, truthful teaching-listing labels and retry behavior remain; no completed-skill suppression was restored. |
| My Skills and assessments | Approved controls, blue treatment, inline status header, pale Basic card and history divider reconciled. Timer urgency, progress, answer selection, readable numbering and secure result/recovery behavior remain. No Advanced entry points reintroduced. |
| Own/public student profiles | Identity, academic pills, statistics and skill-card design retained. Moved secondary rating and badge explanations below the portfolio and into expansion; validated department/unavailable/provisional explanations remain truthful. Saved gender editing remains functional. |
| Notifications, chat, forum/thread, reporting, leaderboard | Approved layouts retained. Review validation, honest unavailable states, peer/self-report boundaries, partner-balanced ranking and distinct-partner eligibility remain. |
| Agreement, session tracking, calendar and confirmation dialog | Approved presentation retained with optional scheduling, independent confirmations and truthful server-time declaration controls. Reference timestamp backdating and mandatory scheduling were not restored. |
| Admin overview, analytics, evaluations, accounts, forum, assessments, academic options, reports, leaderboard and integrity | Approved shell, responsive navigation, tables, chart/filter styling and action hierarchy retained. No underlying admin shell redesign was needed. Basic-only publication status is the intentional assessment difference. |

The [interactive local visual gallery](../playwright-report/defense-final/visual-review.html) compares the matching reference/before/after screenshots by page, viewport and theme. PNGs, contact sheets and JSON matrices are local ignored artifacts under `playwright-report/defense-final`. Useful corresponding examples:

- `before-390-light-dashboard.png` → `after-390-light-dashboard.png` (reference: `reference-390-light-dashboard.png`).
- `before-1280-dark-dashboard.png` → `after-1280-dark-dashboard.png`.
- `before-390-light-basic-availability.png` → `after-390-light-basic-availability.png`.
- `before-390-light-public-profile.png` → `after-390-light-public-profile.png`.
- `after-390-dark-match-expanded.png`, `after-1280-light-hub-matches.png`, `after-390-dark-basic-attempt.png` and the administrator contact sheets.

React review checked native interactive structure, expansion focus, hidden descendant actions, stable IDs/keys, functional state updates and derived values. No new fetching, dependency, scoring factor or business-policy rule was introduced by the visual changes.

## Validation evidence

Focused phase one passed 22 backend tests, 12 disposable API tests, 28 browser cases and two live Basic-only cases before its checkpoint. Phase two passed 56 focused desktop/mobile cases, retaining request, evidence, reciprocal-direction and profile assertions after explicit expansion. New coverage verifies collapsed details/actions, keyboard Enter/Space, focus retention and restoration of compact height.

The complete combined regression run is finished. The first full frontend run passed 498 cases and timed out in the same profile-link test at desktop and mobile because it tried to click an action inside the approved collapsed card. Adding the explicit Show step preserved its evidence/navigation assertions; both cases then passed. Application source was unchanged for that rerun. No global timeout, skip or product safeguard was relaxed.

| Check | Result |
|---|---|
| Backend unit suite | 274 passed; zero failed/skipped |
| All disposable API/migration integration files | 89 passed across 13 independently disposable files; zero failed/skipped |
| Complete desktop/mobile browser suite | 500 cases verified: 498 full-run passes plus both corrected interaction cases passed on rerun; zero skips/flaky cases |
| Guarded recovery-3 sandbox cases | 6 passed; zero failed/skipped |
| Frontend/backend TypeScript | Passed |
| Frontend production and backend builds | Passed; existing frontend chunk-size advisory remains |
| Frontend/backend dependency audits | Zero vulnerabilities in either full dependency audit |
| Existing JavaScript draft snippet verification | 16 snippets executed successfully |
| Basic-only prepare/repeat/check | 15 created, then zero created/15 reused; final check passed |
| Runtime identity, Docker ownership, original seed account access | Passed |
| Additional 320px compact/expanded card checks | 4 passed across Dashboard/KnoxHub and both themes |
| WRMR/partner-balanced/proximity/leaderboard source and Prisma schema versus `1ae7452` | Unchanged |

The final sandbox selection includes rollback-isolated assessment activation/recovery, live Basic availability/rejection and the actual WRMR lifecycle. Legacy persistent multilevel and OAuth collection browser suites require their separately authorized environments and are not run against recovery-3. Their obsolete upgrade interactions were adjusted to explicit internal API starts while retaining grading/history assertions and original environment guards. No opt-in guard was bypassed and no meaningful Advanced assertion was removed.

Evidence filenames include `phase1-*.log`, `phase2-focused.log`, `final-backend-unit.log`, `final-backend-integration.log`, `final-browser.json`, `final-browser-profile-rerun.json`, `final-validation-summary.json`, `final-sandbox.log`, `final-*-types.log`, `final-frontend-build.log`, `final-*-audit.json`, `runtime-final.json` and `final-basic-check.log`. Private runtime manifests, answers and synthetic database records remain excluded from Git.

## Safe local manual acceptance

Start Docker Desktop, then use these commands in PowerShell. Stop on any nonzero exit; do not substitute setup/reset, another sandbox or a hosted URL. The earlier commit-pinned clean-tree preflight wrapper is not the launcher for this new candidate.

```powershell
Set-Location 'C:\KNOXITE\SkillSwap-Integration'
$env:LOCALAPPDATA = 'C:\KNOXITE\recovery-backups\defense-20261204\synthetic-release-runtime'
node knoxite-backend/development/sandbox.cjs start
if ($LASTEXITCODE -ne 0) { throw 'Guarded sandbox start failed' }
node knoxite-backend/development/sandbox.cjs check
if ($LASTEXITCODE -ne 0) { throw 'Sandbox identity/account verification failed' }
node knoxite-backend/development/assessmentDemo.cjs check-basic
if ($LASTEXITCODE -ne 0) { throw 'Basic-bank verification failed' }
node knoxite-backend/development/sandbox.cjs copy-password alice
```

Open `http://localhost:5180`. Sign in as `alicelag@students.knoxite.test` using the clipboard password. Use the same helper with `bob`, `casey` or `admin` for the corresponding `boblag`, `caseylag` or `adminlag` synthetic account at `students.knoxite.test`. Use separate browser profiles/private sessions for independent partner checks. Do not display or paste private settings/passwords into reports. Google remains disabled in this isolated environment; email is captured locally.

1. Check landing, login, registration consent and honest email/provider availability; verify sign-out and protected-route behavior.
2. Check Dashboard and KnoxHub desktop/mobile light/dark; confirm active cards, navigation, supply/demand filters, marketplace versus compatible peers and compact card expansion.
3. Check ranked/unranked reciprocal peers, complete Learning/Teaching lists and WRMR evidence. Assessments are optional and do not affect ranking.
4. Check own/public profiles, full skills and retained historical badge explanations.
5. Start a synthetic Basic assessment: ten questions, 80% threshold, version, timer, progress, readable numbering and selected answers. Reload to check recovery; inspect actual passing/failing results and Amateur. No Advanced card, prompt or upgrade should appear. Manual submissions legitimately create local history; do not reset it afterward.
6. Request a reciprocal exchange, review agreement version and both signatures, then confirm actual sessions independently in two account sessions. Calendar scheduling is optional. No fabricated time offset should appear.
7. Submit each student's review only after both have confirmed all sessions; completion waits for both reviews. Repeat a completed exact-pair exchange while keeping active/pending duplicate protection.
8. Check leaderboard eligibility requires at least two distinct partners; repeated history does not give one partner extra aggregation weight.
9. Check administrator directories, filters, reports, academic options and Basic bank inspection. Advanced publication remains disabled. Avoid changing the demonstration configuration merely to test a button.

For a guarded stop, keep the same PowerShell selection and run `node knoxite-backend/development/sandbox.cjs stop`. It retains the database volume and settings. If Windows hides ownership metadata, use an Administrator PowerShell with the same exact directory/environment assignment; do not force-stop unrelated processes.

## Publication and hosted release gates

The checked-in GitHub workflow triggers on **every push and pull request**, so publishing only this integration branch will run both validation jobs. The YAML contains no deployment job. Repository configuration alone cannot establish externally configured Vercel/Render Git automation, preview branch rules, production branch or deploy hooks. An operator must confirm those settings before authorizing publication; a non-production branch name does not guarantee deployment isolation. Private CI assessment QA inputs must remain configured through the existing secret mechanism, never committed as question/answer files.

After separate publication authorization, the branch-only command is:

```powershell
git -C 'C:\KNOXITE\SkillSwap-Integration' push --set-upstream origin integration/defense-release
```

This command has not been executed. No merge into `dev-justine`, `ui-chaxxie` or `main` is authorized.

| Hosted gate | Read-only preparation / credentials / authorization boundary |
|---|---|
| Railway backup and schema | Operator credentials needed to inspect schema/migration ledger and verify a restorable backup. Actual hosted access, backup execution, migrations or restoration require separate explicit authorization. Local disposable migration compatibility is not hosted schema proof. |
| Existing migrations | Review the released migration set and rollback constraints locally; inspect hosted applied versions only with separately authorized credentials. No new schema change is introduced here. |
| Render configuration | Operator must verify API/CORS/public app URLs, database/TLS settings, signing secrets, upload/mail configuration and production mode privately. Keep `ADVANCED_ASSESSMENTS_ENABLED=false`; changes/restarts/deployments need authorization. |
| Academic content | All 15 draft banks require genuine expert review and actual publication approval. Use the documented Basic workflow; no synthetic database or validation-record copy. |
| Registration and consent | Verify actual institutional domains/campus suffix, approved notice version and evidence, official programs/year levels and validated department mapping. Draft local consent is not hosted institutional approval. |
| Verification/recovery email | Credentials and authorized test accounts needed for provider/domain checks and end-to-end links. Sending hosted messages or changing provider/configuration requires authorization. |
| Google Sign-In | Confirm configured production client/audience, authorized origins and redirect policy, institution restrictions and account linking using separately authorized accounts. Local synthetic Google-disabled tests do not verify the live provider. |
| Vercel frontend | Operator confirms `VITE_API_BASE_URL` points to the approved HTTPS backend and preview/production scopes are correct; confirm Git branch automation before any push. Environment updates and deployment need authorization. |
| KnoxHub compatibility | Verify the deployed old client receives the legacy array; the new client requests discovery-v1. Both contracts passed local tests. Authorized hosted smoke checks still required. |
| Deployment and rollback | Deploy approved backend first, verify health/contracts with Advanced false, then deploy frontend. Preserve last good backend/frontend artifacts and private environment snapshots. Frontend rollback must target a compatible backend; backend rollback must account for the actual migration ledger and schema, rather than blindly down-migrating or restoring over student activity. |

Recommended sequence: complete local manual acceptance → approve genuine Basic content and institutional settings → confirm hosted backup/schema and external branch automation → explicitly authorize integration-branch publication → review CI/PR → explicitly authorize the selected release → deploy backend and validate compatibility → deploy frontend → run authorized hosted acceptance → retain artifacts and rollback references. The local code and screenshots do not remove these hosted release gates.

## Changed files

Application/backend changes: `knoxite-backend/development/assessmentDemo.cjs`, `knoxite-backend/routes/admin.ts`, `knoxite-backend/services/assessmentService.ts`; `src/app/components/AssessmentBadge.tsx`, `AssessmentPrompt.tsx`, `HelpGuideDialog.tsx`, `MatchCard.tsx`, `admin/AssessmentDirectory.tsx`; `src/app/pages/AssessmentPage.tsx`, `MySkillsPage.tsx`, `PublicProfilePage.tsx`.

Validation changes: backend `assessment-demo.test.ts` and integration `api.test.ts`; browser `assessment-recovery.spec.ts`, `marketplace-contract.spec.ts`, `student-ui.spec.ts`, `workflows.spec.ts`; sandbox `assessment-activation.spec.ts`, `assessment-collection.spec.ts`, `basic-defense.spec.ts`, `persistent-assessments.spec.ts`, `wrmr-lifecycle.spec.ts`.

Documentation: this report, `DEFENSE_BASIC_ASSESSMENTS.md`, `DEFENSE_ASSESSMENT_INVENTORY.md`, and the historical notice in `SANDBOX_ASSESSMENT_AVAILABILITY.md`. Final diff inspection and a credential-pattern scan found no actual credentials, private configuration, student-data export or sensitive backup in the proposed changes. Three matched database URI literals are explicitly synthetic guard-test inputs, not usable credentials; no secret allowlist was applied to application configuration. Question source, schema and scoring-methodology files are unchanged. The thesis manuscript is unchanged; the assessment guide identifies scope/diagram/evaluation/future-work sections for the team's review.
