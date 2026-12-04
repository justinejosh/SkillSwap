# Knoxite UAT correction report

The integration branch started this phase at `1ed5cdf`, which contains the Google challenge 429 fix. The three implementation checkpoints cover Chat and exchange layout, notifications and guidance, then presentation and content handling.

## Session confirmation and hosted compatibility

The supplied Session 2 screenshot shows the simplified dialog and the exact message produced by the server's unsupported-field validation. The current frontend submits `{"sessionNumber":2,"completedNow":true}`. The backend at `048e104` accepts only `sessionNumber` and `completedAt`. The current backend accepts the new server-timestamp intent and keeps the explicit-time contract for older clients. It rejects combining both forms. No timestamp fallback or browser-generated completion time was added.

A public, read-only fetch identified `index-nJL03S9x.js` at `https://knoxite.vercel.app`. Its bundle contains `completedNow` and targets `https://skillswap-backend-staging.onrender.com/api`. This fingerprints the inspected asset and API configuration. The asset does not expose a source SHA, and GitHub returned no deployment records through the repository deployments API. The Render health request did not produce a verified deployment revision. The screenshot does not contain a Network payload or provider deployment ID. A mismatched backend remains the leading hypothesis for the actual incident. These findings cannot rule out a stale browser asset, another backend target, or a request with an additional unsupported field.

Local verification exercises Sessions 1 and 2 for both participants through the UI fixture and the actual Express route with an in-memory Prisma double. The route test checks sequential validation, participant authorization, one-time counters on replay, rejection of mixed timestamp fields and authoritative server timestamps. The isolated suite does not exercise database locks. The disposable MySQL runner could not run because Docker Desktop's Linux engine was unavailable.

### Backend-first rollout

1. From Vercel's deployment details, record the Git SHA and asset hash used by the testers. From Render's deployment details, record the live Git SHA and service. In the browser's Network panel, verify the target host and redacted failing JSON. Do not copy credentials, tokens or student data.
2. Run comprehensive CI on the candidate and the relevant real-database disposable integration checks. Review Render schema/migration readiness with the operator. The UAT changes use existing records and require no new schema migration. Keep Basic-only configuration and approved institutional authentication.
3. Deploy the reviewed backend revision to the intended environment after separate authorization. Verify the deployed SHA and check `completedNow`, recent activity, and message/reply submission IDs using synthetic or authorized staging accounts. Confirm legacy frontend request forms still work.
4. Build and release the frontend against that verified API. Repeat the checklist below. If rollback is needed, roll the frontend back first before considering a backend rollback that removes contracts the newer client requires.

## Issue status

| UAT issue | Resolution and verification boundary |
| --- | --- |
| Session 2 unsupported fields | Local contracts and hosted asset confirm the compatibility risk. Provider SHAs and the incident request remain unverified. |
| Marketplace terminology | Student Skills labels general browsing. General cards keep identity, skill summaries and profile navigation, with no badge, WRMR score or reciprocal action. |
| Inline score details | Removed from cards. The existing profile action carries matched evidence into a collapsed portfolio disclosure scoped to the signed-in viewer. WRMR calculation and APIs remain intact. |
| Composer and scrolling | Multiline textarea, bounded growth, 4,000-character limit from the existing API, near-limit counter, draft/error handling, independent transcript scrolling and a jump-to-latest action. Scroll and draft state are scoped to a conversation. Existing history endpoint returns the full conversation, so no pagination protocol was added. |
| Links | React text nodes and HTTP/HTTPS anchors, common bare domains normalized to HTTPS, punctuation/newlines retained, and external links use noopener/noreferrer. No link previews or background fetches. |
| Moderation | Existing report and admin review retained. Central server checks apply to new Chat submissions using conservative English/Filipino whole terms and targeted phrases, ignoring technical URLs. Basic matching cannot reliably understand context, quoted abuse or every form of harassment. There is no automatic sanction or rewriting of records. |
| Exchange guidance | Dashboard acceptance and first active Chat visit use dismissible inline guidance. Bilateral approval and eligible review produce links from server state. Existing tracking continues to show the independent review requirement. |
| Notifications | Authenticated polling uses the bounded recent-history feed described below. Toasts baseline existing history on startup, suppress repeats and omit pop-ups for the currently open exchange. Sound is opt-in, uses an original short Web Audio tone, and waits for user activation. |
| Header and narrow layouts | Shared student header surface and spacing preserve each page's width. Tracking and Agreement headers scroll in normal flow. Chat uses an independent scroll region and visual viewport height. |
| Google challenge, assessments, and methodology | The Google 429 commit remains in the branch. No change to assessment banks, grade rules, institutional policy, WRMR weights, reciprocal eligibility, reviews, or session confirmation runtime. |

## Notification coverage

The feed reads committed records for the authenticated student. Event identifiers come from the source row or agreement version, so polling the same record produces the same ID. Message and forum submissions from the new frontend reuse their UUID on a retry of the same draft. The backend returns an existing record only if its actor, destination and content match. Older clients may omit the submission ID.

| Event | Recipient and source |
| --- | --- |
| Incoming request | Receiver, from the stored request |
| Accepted or declined | Original requester, from the resulting state. Accepted links to the linked exchange |
| One approval | Opposite participant, from the current agreement version and partner approval time |
| Final bilateral approval | Both participants, from two approvals and confirmed state |
| Session confirmed | Other participant, from the committed confirmation row |
| Review available | Eligible participant without their own review, from two completed counters and the last confirmation |
| Exchange completed | Both participants, from completed status and timestamp |
| Chat message | Receiver, excluding the sender and scoped to exchange membership |
| Forum reply | Thread owner when another student comments. The existing model has flat comments |

Recent Activity is reconstructed from current source records and shows up to 100 events. Deleted content or replaced agreement state can remove prior events. Read timestamps, guide dismissal and audio preferences are stored per student in the browser. They are not synchronized between devices. The feed avoids schema changes and does not provide an immutable notification archive.

## Manual multi-user acceptance

Use two authorized student accounts and an isolated exchange.

- Browse general skills and reciprocal matches in KnoxHub. Verify only reciprocal cards display a score or Unranked, and only they offer Request Swap. Open a matched portfolio to inspect evidence.
- Send a request from A to B. B should see an unread count, toast, and history entry. Accept as B and confirm the guide appears for A with the correct agreement link. For a separate request, verify declining reaches A.
- Approve as A only. Verify B receives the partner approval and that the exchange is still pending. Approve the current version as B. Verify the active event and correct Chat link.
- Open Chat and follow the first-visit guidance to Swap Tracking. Return to Chat and verify the guide does not repeat. Send multiline text and a safe link in both directions. Check desktop Enter, Shift+Enter, mobile explicit Send, keyboard composition, draft retention and message read position.
- While one student reads older messages, send from the other. Confirm the reader stays in place and can jump to the latest message. Open another exchange and return to verify separate view state.
- Test a forum reply, a reply to your own thread, duplicate polling, mute and actual sound after enabling it. Verify an account switch or logout never exposes another student's notification.
- Complete and confirm Sessions 1 and 2 independently. Verify review stays unavailable until both finish, and the exchange closes only after both reviews. Confirm a legitimate repeated swap remains possible under the existing rules.
- Check desktop and a physical mobile device in light/dark modes, including the system keyboard, tablet widths and long student/skill names. Browser emulation covers the specified widths and touch gestures. Physical-device and provider rollout checks remain separate.

The before references are the supplied Chat, match card, listing, Tracking and Agreement screenshots. Local after captures use synthetic data. Generated artifacts use dedicated test output directories and are excluded from Git. No existing report directory is used as an HTML reporter root.

| Before reference | Local after capture under `playwright-report/uat-final/screenshots` |
| --- | --- |
| Images 6–7, Chat input and transcript | `chat-320-short.png` |
| Image 8, match details inside the card | `dashboard-match-light.png`, `portfolio-evidence-dark.png` |
| Image 11, general listing terminology | See the Student Skills and reciprocal browsing assertions in the focused browser log |
| Image 9, Tracking header obscuring the top of the card | `swap-tracking-390-light.png` |
| Image 13, Agreement header and exchange | `agreement-390-dark.png` |
| Images 4–5, 12 and 14, toast and notification visibility | `notification-desktop.png`, `notification-mobile.png` |

These pairs show the reported behavior and its replacement. The before captures contain real team content and were not copied into the repository. After captures use fixtures and comparable layouts, with different data from the hosted screenshots.

## Local validation

- Phase A baseline selection passed 18 browser cases across desktop and mobile. Its new composer and scroll cases passed in both projects.
- Phase B passed selected notification and dual-participant browser checks in both projects. The final verification also passed the request-acceptance guide and persistent dismissal checks.
- The combined focused pass completed 52 browser cases. After visual review, the Chat follow-up addressed clipping from card spacing and the short-height guide. Eight Chat tests passed during the follow-up, and all four cases specifically affected by the last short-height adjustment passed again. Checks cover composer containment and hit testing, touch scrolling, IME Enter, HTTP links, retained drafts and latest-message navigation. Dashboard, KnoxHub, Notifications, Tracking and Agreement passed checks at 320, 360, 375, 390, 430, 768 and 1280px in light and dark, in both projects.
- Five backend checks passed, including the real session route exercised with a disposable in-memory exchange, recipient scoping, repeat submission identity, and moderation validation. Frontend and backend types, frontend build and diff checks passed.
- A complete browser run, full release CI, disposable MySQL and physical-device testing remain outstanding. The disposable MySQL engine was unavailable. No hosted database or deployment configuration was accessed or written.

Local checkpoints are `ab945a0` for chat composition, scrolling and exchange layout, and `6ff20e7` for workflow guidance and notifications. The third commit contains presentation, safe links, moderation, retry handling and this report.
