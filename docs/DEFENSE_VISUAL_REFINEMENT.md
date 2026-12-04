# Student information hierarchy and Chat-first refinement

This local update follows candidate `806fa3f` on `integration/defense-release`. The pre-change checkpoint is `defense-before-refinement-806fa3f`. Initial presentation changes are recorded at `a00c685`; the completed report checkpoint identifies the final local revision. The accepted earlier rollback reference `defense-pre-final-1ae7452` remains available.

## Visible changes

- Match cards keep the approved compact identity, score/Unranked and skill-summary header. Expanding shows **View Profile to See Skills** and **Request Swap** first. Rating, completion, proximity, distinct partners, missing/limited evidence and complete reciprocal skills sit under a separately closed **Match Details** disclosure. Full offered/wanted lists remain available in the public portfolio. General marketplace listings still receive no reciprocal score or swap action.
- Removed the inline matching explanation and its spacing from Dashboard and KnoxHub. The shared **How Knoxite Works** dialog is the general guide for reciprocal matching, WRMR weights, missing evidence, badges, partner-balanced aggregation and leaderboard eligibility. It explicitly distinguishes the maximum ranking score from a probability and explains that balancing reduces, rather than eliminates, manipulation. The same existing help control is available from KnoxHub, the portfolio and Leaderboard.
- Ordinary badge legends now contain only: **Not Assessed:** Basic knowledge assessment not passed yet. **Amateur:** Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification. My Skills retains its collapsible **About skill badges** control. The same legend is reused by the other student surfaces. Historical Verified information appears only on an actual retained Verified badge or result; its meaning is unchanged.
- Portfolio identity, biography, program/year, statistics, complete skills, badges and reporting remain prominent. A compact **Academic information pending/unavailable** disclosure replaces the provisional banner and standing explanatory paragraph. Its expanded content retains proposed-college, missing-field and unvalidated-proximity disclosures; no mapping is inferred or fabricated.
- Tracking and agreements coordinate sessions through Chat. The normal journey has no Schedule Sessions/View Sessions action or scheduling-pending phase. Existing saved schedules remain reachable through a secondary **View saved session history** link when dated schedule records exist. Calendar implementation, historical records, schedule editing protections and the existing route/API contracts are retained.
- Confirmation now contains the existing icon, session number, short partner-specific message and branded Cancel/Confirm actions. There is no earlier-time checkbox, date input or timezone instruction. Submission contains only `sessionNumber` and `completedNow: true`; the backend supplies the declaration timestamp. No device time or artificial offset is generated. The record describes a completion declaration, not independent evidence of physical participation.
- Tracking retains independent counters, progress, actual disabled reasons, refresh, agreement/review access, cancellation and completion status. The single participation instruction is: **Confirm each session after completing it. Your partner must confirm independently.** Historical confirmation labels distinguish a declared completion from independently verified attendance.
- Help and confirmation dialogs restore keyboard focus to their openers. When a successful final confirmation removes or disables its opener, focus returns to **Refresh status** instead.

## Preserved scope

All backend files, configuration policies, Prisma schema, migrations, assessment drafts and question-bank helpers are unchanged relative to `806fa3f`. WRMR computation, reciprocal eligibility, partner balancing, repeat-exchange policy, leaderboard requirements, server temporal validation, participant authorization, review validation and legacy explicit-timestamp API support are unchanged.

Basic remains the only active assessment progression: Not Assessed → Basic assessment → Amateur. There are no new Advanced entry points. Historical earned tiers and results retain their original meaning. The previously published 15 synthetic Basic banks were not edited or republished.

No database operation was performed for this refinement. Browser validation uses intercepted synthetic API responses and in-memory fixtures. No original-worktree file, hosted service, production credential, deployment setting or real student record was accessed or changed. No push or deployment was performed.

## Visual evidence and reference boundary

The two supplied attachments contained text instructions and no image files. The visual reference therefore uses the audited `ec5fe31` frontend and retained groupmate reference material. The rendered reference MatchCard and PublicProfile components were checked byte-for-byte after line-ending normalization against that revision.

The new evidence directory is `playwright-report/visual-refinement`, excluded from Git. It preserves the earlier defense-final evidence separately. `gallery.html` compares corresponding states by viewport and theme, with full-size image links.

- 48 before captures at `806fa3f` and 48 after captures use the same fixture data, 1280×900 or 390×900 viewport, device scale/zoom 1 and light/dark preference.
- 12 additional approved-reference captures use identical data for collapsed/expanded Dashboard cards and the student portfolio.
- States include Dashboard and KnoxHub cards, Match Details, portfolio and academic details, help, badge legend, tracking, confirmation and agreement.
- All completed capture matrices report zero page errors and document horizontal overflow. Supplemental 320px keyboard/viewport checks cover disclosures, help, confirmation, focus return and Message navigation.

Useful file pairs: `before-390-light-dashboard-expanded.png` / `after-390-light-dashboard-expanded.png`; `before-1280-dark-dashboard-details.png` / `after-1280-dark-dashboard-details.png`; `before-390-dark-portfolio.png` / `after-390-dark-portfolio.png`; `before-390-light-confirmation.png` / `after-390-light-confirmation.png`; and `before-390-light-badge-legend.png` / `after-390-light-badge-legend.png`.

## Validation

The focused run exercised 56 cases. It initially passed 53: two new rejection-test cases attempted to inspect the inert background while their modal was open; one mobile profile load was interrupted during development reloads. The test now closes the modal before inspecting the unchanged counters. Both rejection cases and both profile cases passed on a targeted rerun, alongside two saved-history/retry cases (six targeted passes). Navigation, full lists, scoring evidence, history locks, server intent and independent-progress assertions remain present.

The full browser run retains the repository's assertions, viewport projects and timeouts. Its local wrapper gives Vite a separate dependency cache and excludes generated Playwright artifacts from file watching, avoiding trace-file page reloads. It does not change application behavior or suppress runtime errors. Reproduction configuration and complete logs are retained in the evidence directory.

The full desktop/mobile run at `a00c685` completed **508 cases: 506 passed and two failed**. Both failures were the same obsolete expectation that the removed "Raw swap totals are shown as history" paragraph remained visible. Ordering by distinct partners, visible raw totals and all other functional assertions passed. The updated test retains those assertions, checks the individual partner/completion labels, and verifies the centralized ranking explanation.

A supplemental keyboard check found missing focus return after manually opened dialogs. The final follow-up adds explicit opener restoration and a safe Refresh fallback when a completed session removes its opener. **All 26 final targeted browser cases passed**, including both corrected leaderboard cases, both viewport projects, the new final-session focus tests, help keyboard access, server rejections, completed-now intent, independent progress, historical schedule access and portfolio disclosures. These were run after the focus patch; the entire 508-case run was not repeated after that narrow patch.

**All six supplemental 320px keyboard/viewport groups passed**, covering Dashboard and KnoxHub in both themes, small-height help, native disclosures, confirmation focus, Message navigation and zero synthetic mutations on cancellation. The comparison gallery also passed all 48 selector combinations with every image loading and no page errors. Final `npm run typecheck` and `npm run build` passed. The build retains the existing advisory about a bundle larger than 500 kB; unrelated bundle refactoring is outside this refinement.

Complete evidence is local and excluded from Git: `full-browser.log` / `full-browser.json`, `final-focused.log`, `accessibility-final.log` / `accessibility-results.json`, `gallery-verification.json`, `final-types.log` and `final-build.log`. The 48 after captures describe the initial presentation checkpoint; supplemental 320px captures and final keyboard checks validate the subsequent focus-only fix. No failures remain unresolved from these runs.

Backend/database suites are not rerun for this presentation-only phase because the backend is unchanged and the user prohibited database changes. The prior candidate's backend results remain historical evidence, not newly executed tests. Current preservation is established by the empty backend/schema/policy diff and the absence of database operations in this phase.

## Files and review

Changes are limited to student presentation components/pages and their browser assertions: AssessmentBadge/AssessmentLegend, HelpGuideDialog, MatchCard, MatchResults, ExchangeSummary, the saved-history link, My Skills, Dashboard, KnoxHub, Leaderboard, student portfolio, assessment-result copy, agreement and tracking. The shared Calendar and API implementation are unchanged.

The expected next step is team manual review of the local gallery and candidate. Genuine academic content approval and the previously documented hosted release checks remain outstanding; this visual update grants no hosted publication or deployment authorization. See `DEFENSE_FINAL_CANDIDATE.md` and `DEFENSE_BASIC_ASSESSMENTS.md` for those separate gates and the existing guarded local login/start instructions.
