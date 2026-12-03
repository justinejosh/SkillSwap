# Regression recovery classification

Counts below are historical failing browser executions, including desktop/mobile variants. A test name does not establish the security defect it intends to investigate. All original behavior/security assertions are retained; approved presentation and fixture changes are reconciled explicitly.

Categories: A functional regression; B security/data integrity; C API contract; D approved presentation requiring test reconciliation; E unapproved business policy; F test environment/infrastructure.

| Area | Baseline #26 | Incoming #28 | Classification and resolution |
|---|---:|---:|---|
| Account recovery | 2 | 2 | D: compact logo is a home link; keep expiry, retry, theme and overflow checks |
| Admin console | 4 | 18 | D: Student Evaluations terminology, table names and flat backgrounds; retain filters, counts, pagination and authorization |
| Assessment recovery | 2 | 2 | A/B: restore full mechanism, truthful levels/tiers/history; enforce temporary Advanced restriction on server; preserve drafts |
| Dashboard/report | 4 | 4 | D: heading changes; retain report behavior and layout assertions |
| Flexible sessions | 0 | 14 | A/B/D: retain simplified dialog; server completed-now mode plus optional earlier reporting, optional calendar and independent confirmation |
| Google/registration | 18 | 18 | D: label casing, email heading and shared control padding; retain real consent and provider/error/security assertions |
| Loading skeletons | 2 | 2 | C/D/F: exercise the actual hub endpoint and use the shared accessible reduced-motion skeleton |
| Preset skills | 0 | 2 | D: renamed skill tab; retain canonical ID selection, touch and keyboard behavior |
| Session navigation | 4 | 4 | D: updated hub heading; retain server-role, request-count and history assertions |
| Student UI | 16 | 30 | A/B/D: semantic articles/native expansion, evidence explanations, unique Back control, cancellation independence, responsive controls and current labels |
| Surface/scheduling | 10 | 14 | A/B/D: flat approved surfaces; authoritative eligibility and stale-state recovery; keep optional/historical scheduling |
| General workflows | 24 | 36 | A/C/D/E/F: restore assessment/matching/evidence behavior, correct hub fixtures and discovery interaction, preserve leaderboards, remove repeat ban |
| Session security | 1 | 1 | D: select a mobile conversation before checking private-message expiry and polling cessation |
| Session timeouts | 1 | 1 | D: select again after mobile reload; retain idle-time and no-polling-renewal assertions |
| **Total** | **88** | **148** | **60 additional incoming failures; no blanket deletion, skips or global timeout increase** |

## Backend and cross-cutting findings

- A/E: the two undefined-matchScore errors came from suppressing a completed partner, rather than an undefined metric calculation. Restore reciprocal candidates after completion.
- A/E: the unexpected request 409 came from the unsupported exact-pair repeat ban. Legitimate same-pair, reversed and partially reused exchanges remain allowed; pending/active duplicates remain blocked.
- B: replace the two-minute client-clock subtraction with an explicit server-generated declaration time. Preserve timezone-aware historical reporting and separate server submission timestamps.
- C: preserve the legacy hub array and its descriptive details DTO. The versioned discovery shape uses null details for nonreciprocal profiles; no nonreciprocal WRMR score is calculated.
- A/B: restore Advanced implementation/history while default-closing starts, pinned-question reads and grading until content review. Keep original deadlines, tiers and unexpired tab-local drafts.
- F: fresh synthetic setup used an incomplete historical bootstrap and outdated seed payloads. New empty owned instances now use existing release migrations, normal consent and canonical presets. Existing nonempty schemas are never silently rewritten.
- F: Prisma-generated formatting and directive relocation caused needless Windows DLL regeneration. The readiness check now compares significant schema tokens/directives while retaining quoted values and version/model checks.
- F: repeated diagnostics on a long-lived synthetic instance reached the unchanged registration throttle. A normal restart of only the newly owned validation services isolated subsequent runs; no authentication limit was relaxed.
- F: the two theme-history scenarios each perform sixteen document navigations. On the resumed Windows run, completed navigations took roughly 1.4–2.1 seconds each and exhausted the shared 30-second test budget at final Forward. Only these scenarios receive 45 seconds; route, reload, history, theme and overflow assertions remain intact. No global timeout or assertion retry was increased.
- F: the responsive-polish scenario combines twenty-four document loads with screenshots and layout checks. It also exhausted the shared 30 seconds during navigation, so its specific budget is 60 seconds. Every theme, width, badge, layout and overflow check remains; application deadlines and the global test timeout are unchanged.
- F: the remaining-workspaces review reached the last of twelve document loads plus six captures but exhausted 30 seconds on mobile. Its specific budget is 45 seconds; all routes, widths, captures, overflow and page-error assertions remain.
- F: a WRMR lifecycle assertion accidentally matched the test student's own wrmr namespace. It now checks score-label terminology separately while preserving the probability/false-success-claim assertions.
- B: a development-only tar advisory was resolved with a targeted override; production dependency audit was already clear.

See DEFENSE_RELEASE_RECOVERY.md for protocols, content authorization, deployment order and rollback. Final counts are recorded separately in the release validation report. Diagnostic failures are not represented as passing checks.
