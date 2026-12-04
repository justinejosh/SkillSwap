# Google challenge 429 recovery

Scope: Google challenge request timing, duplicate initialization/submission, Retry-After handling and proxy-bucket investigation. No authentication policy or rate-limit setting changes.

## Confirmed causes in the candidate

- GoogleSignIn prepared a challenge automatically when provider discovery supplied a client ID. Mounting login/signup, retrying and cancelling onboarding could spend another challenge without a new sign-in decision.
- The challenge was requested before loading Google's SDK. A blocked SDK still consumed the server budget.
- Preparation lacked a synchronous in-flight guard. A generation counter discarded stale results but did not prevent duplicate requests.
- The shared API error wrapper discarded Retry-After. Google retry controls had no server cooldown to enforce.

Provider discovery still uses its existing read-only availability request. It does not allocate a Google challenge.

## Minimal correction

Google initialization now starts only after explicit intent. The first existing-label button prepares the official nonce-bound Google button; the user then uses Google's button to submit its credential. The SDK must load successfully before requesting a challenge. No popup is opened automatically or programmatically clicked.

Synchronous preparation/readiness guards prevent overlapping initialization. Each challenge callback submits at most one credential, even if the SDK calls it repeatedly. Existing generation checks reject responses/callbacks from an abandoned page. Cancelling onboarding returns to an idle state without preparing another challenge.

ApiError now carries Retry-After metadata. A Google-specific helper supports delta-seconds and HTTP-date formats, remembers the deadline in memory/sessionStorage across navigation/reload, and blocks retries until it expires. Only a timestamp is persisted: no nonce, browser proof, ID credential or Google token. Login and linking cooldowns are separated.

Countdown/expiry timers update the UI and then stop; expiry does not make a request. A new user action is required. A missing, inaccessible or malformed header causes a conservative 60-second client delay, not a changed server limit. Invalid/non-JSON gateway error bodies still preserve readable Retry-After headers.

## Render proxy investigation

The candidate explicitly disables Express trust proxy. The existing throttle keys its unchanged **10 attempts per 15 minutes** budget by req.ip and registered route. With proxy trust disabled, req.ip comes from the socket peer, rather than the forwarded client chain.

[Render's networking guidance](https://render.com/articles/how-render-handles-ddos-attacks) says its Cloudflare/load-balancer path exposes a proxy IP by default. Therefore, **if this configuration is deployed on that ingress**, distinct real clients reaching the same proxy peer can share a rate-limit bucket. The targeted backend test reproduces this: varying X-Forwarded-For and route spelling does not reset the same socket-peer budget, and attempt 11 is rejected with an exposed Retry-After header.

This is a confirmed configuration risk, not an observation of the live incident. Hosted logs, actual deployed revision and ingress topology were not inspected; no hosted requests, settings or databases were changed.

Do not enable trust proxy=true, hardcode an unverified hop count, use the leftmost forwarded address directly, or raise limits to mask the problem. [Express requires trust configuration to match every supported ingress path](https://expressjs.com/en/guide/behind-proxies/).

Before a proxy correction, the operator must verify the deployed revision, socket peer, trusted ingress ranges/hops and how every Render/custom-domain/optional additional proxy path appends or overwrites forwarded headers. Then test separation of two genuine client IPs and resistance to forged prefixes/direct ingress before activating a narrowly trusted policy. Shared campus NAT can still legitimately share an IP even with correct proxy attribution; that separate policy question is unchanged.

## Preserved safeguards

Backend runtime source is unchanged: provider approvals, institutional domain/campus/Workspace restrictions, origin/content checks, signed token verification, nonce/browser-proof binding, challenge expiry/purpose/one-time use, replay rejection, explicit password/session-based linking, consent, suspension checks and session creation remain as before. No limiter is removed or increased. Basic assessments, WRMR, exchanges, databases and the original worktree are untouched.

## Targeted validation

Browser selection is limited to functional Google authentication, the new challenge/cooldown cases and the Google suspension sign-in case, in desktop and mobile projects. Unrelated email-only, legal-only and presentation cases are excluded.

- Final focused browser run: **50 passed (54.8 seconds)** across desktop/mobile, with all selected assertions retained.
- Eight cooldown/linking cases passed after fixture correction.
- Thirteen selected backend Google-auth/rate-limit checks passed, using offline verification and in-memory database doubles.
- Frontend TypeScript, backend compilation and frontend production build passed.
- No complete browser/backend/integration suite, new dependency installation or database operation was performed.

The first focused browser run passed 44/50. Its six new cooldown failures exposed test-fixture problems: mocked 429s omitted the real backend's CORS exposure header, and unpaused clock time advanced during navigation. Corrected fixtures expose Retry-After and pause the clock so assertions still enforce disabled-before-expiry, enabled-at-expiry, no automatic retry and no duplicate requests. No functional assertion was removed or relaxed.

Logs and the preserved initial traces are under playwright-report/google-challenge-debug; the final HTML report and test-results use dedicated Google-debug directories. These generated files remain excluded from Git.

Nothing was pushed or deployed. Live proxy attribution remains an operator verification step before rollout.
