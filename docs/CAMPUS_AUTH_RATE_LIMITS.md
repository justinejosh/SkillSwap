# Campus authentication rate limits

## Why the group test could fail

The earlier router applied a 10-request, 15-minute budget to each source IP and route for registration, verification, recovery and Google. Password login had a separate 10-failure IP budget that included all in-flight requests. Eleven legitimate clients could therefore receive a 429 before any password check finished. Existing clients on the same campus NAT share a public IP even when the server attributes the IP correctly.

Express proxy trust remains disabled. Knoxite keys network limits on the TCP peer and ignores forwarding headers. Render documents that applications behind its load balancers see a proxy IP by default. Distinct campus networks can therefore also share one budget through a common proxy peer. That is a verified property of the configuration, while the precise bucket and deployed revision involved in the team's incident remain unknown. [Render proxy behavior](https://render.com/articles/how-render-handles-ddos-attacks) and [Express proxy trust](https://expressjs.com/en/guide/behind-proxies/).

## Local policy

Every endpoint has a distinct budget. Aggregate quotas below are per process, across all network keys for that endpoint. The network and aggregate ceilings protect against identifier rotation. Typed, canonical identities are hashed in memory. They are consumed before account lookup, with the same rules for existing and unknown addresses. Challenge and token keys are operation capabilities. They are useful for controlling retries and replays, but fresh client-generated values cannot identify a stable device.

| Endpoint | Identity allowance | Network / aggregate | Rationale |
| --- | --- | --- | --- |
| Register | 3 requests per normalized email per 60 min | 160 / 480 per 15 min | Allows correction or a small retry sequence. The longer address window suppresses repeated signup attempts. Network headroom above a 100-person orientation allows retries while capping bcrypt, consent writes and verification dispatch. |
| Password login | 10 failed credentials per normalized email per 15 min | 80 / 320 failures per 15 min and 300 / 900 total attempts per 5 min | Retains the ten-failure protection on the targeted account. A valid login neither consumes nor clears failures. Known verified-password policy rejections do not count as incorrect credentials. Distinct-account rotation still hits the network or aggregate failure ceiling. The separate shorter total budget caps sustained work, including successful traffic and malformed attempts. |
| Verification resend | 3 requests per email per 30 min | 180 / 540 per 15 min | Limits inbox flooding through a verification link lifetime. A full cohort can request delivery while leaving headroom for intermittent retries. |
| Password reset request | 3 requests per email per 30 min, separate from resend | 180 / 540 per 15 min | Limits unwanted recovery mail over two 15-minute link lifetimes. The 202 response continues to conceal whether any eligible account exists. |
| Verify email | 5 attempts per token per 10 min | 240 / 720 per 10 min | Allows several legitimate clicks and requests across a large cohort. Redemption is a lightweight transaction and the one-time token remains the source of authority. |
| Redeem password reset | 5 attempts per token per 10 min | 150 / 450 per 10 min | Provides capacity for one recovery burst plus errors while limiting the more expensive bcrypt and session-revocation path. |
| Change password | 10 attempts per authenticated account per 15 min | 160 / 480 per 15 min | Account and current-password checks permit stricter identity scoping. Network cap bounds password hashing across accounts. |
| Google challenge | 4 requests per browser proof hash per 10 min | 180 / 540 per 10 min | Allows an explicit sign-in attempt plus retries, shares the limit across route aliases, and bounds challenge persistence across rotated proofs. Challenges still expire after five minutes. |
| Google credential exchange | 4 requests per challenge ID per 10 min | 200 / 600 per 10 min | The signed credential, nonce, purpose, browser proof and one-time consumption remain mandatory. The network cap allows one cohort and recovery from cancelled sign-in attempts while bounding verification work. |
| Google onboarding | 6 requests per onboarding ticket per 10 min | 160 / 480 per 10 min | Allows separate consent and academic corrections and a final submission, with room for a retry. The original one-time ticket validator still rejects replays within that allowance. A new ID alone cannot manufacture an eligible Google identity. |
| Google link challenge, link and unlink | 10 attempts per authenticated account per route per 15 min | 160 / 480 per route per 15 min | These are password-gated account changes. Limits use the authenticated actor while bounding shared work. The private local OAuth inspector retains its separate policy. |

The network numbers provide operation-specific headroom around the measured cohort and put a finite ceiling on each class of abuse. The aggregate ceilings allow up to three network-sized quotas in one process before shared protection applies. These are conservative initial policy choices. Verification and recovery token lifetimes remain independent of rate-limit windows. The five-minute acceptance period does not determine the other cooldowns.

HTTP 429 includes Retry-After in integer seconds and the same number in the JSON response. When several quotas are exhausted the longest blocking window wins. Account in-flight saturation advises one second and queue saturation advises two seconds. Those short advice intervals represent transient capacity, not punishment windows. Existing password and Google clients continue to handle cooldown responses.

## Work and abuse boundaries

- One shared FIFO queue admits at most four active auth operations and up to 128 waiting requests. Dropped connections leave the waiting queue. Registration checks form and eligibility before querying academic options, and finds any duplicate account before hashing. Authentication JSON requests are capped at 32 KiB, enough for the supported Google credential and surrounding metadata.
- Each endpoint's identity store caps at 4,096 entries and its network store at 1,024. The aggregate store uses one entry per policy. Expired entries are removed on access with periodic sweeping, active buckets are not evicted to make room, and new keys fail closed if capacity is exhausted. A 60-second capacity retry is advisory.
- Password failure counters settle once and retain accumulated failures after successful authentication. Queued password requests are checked for failures at admission, so identifier rotation cannot enqueue an entire successful bypass of the failure cooldown. Aborted running password attempts count as failures.
- Google challenge expiration cleanup is coalesced to one successful sweep per minute per process. Expiry and consumption validation still happen on each credential request.
- The server retains institutional email format, email ownership, origin and Google Workspace restrictions, consent, suspension checks, password hashing costs and existing generic login/recovery replies. The new limiter does not query the database to classify rate-limit keys.
- The defense is bounded, not a proof of humanity. An automated sender can still spend part of the allowance by rotating plausible addresses. A sustained or distributed attack can exhaust larger limits and delay legitimate requests. An attacker focused on a single email can temporarily lock that address. Valid campus traffic during an attack is not guaranteed unconditional admission.

## Deployment verification

No hosted service was load-tested. On the actual Render service, verify the live SHA, plan resources, email delivery quotas, and the socket peer and sanitized forwarding chain from approved staging clients on different networks. Inspect every ingress path, including any custom domain or proxy. Only enable a trusted-IP policy after confirming which peer is trusted and which address it adds or overwrites. A guessed hop count or raw leftmost forwarded header would weaken the limit. Correct attribution would still leave a campus NAT as a shared IP, so retain the identity layer.

The windows are in process. Restarting or replacing the process resets them. Multiple replicas each hold separate counters and queues, so the effective combined budget can multiply. If deployment uses replicas or must keep cooldowns through restarts, coordinate the quotas with a shared rate-limit store or trusted edge controls. Those integrations need separate validation and hosted authorization. Validate actual Render CPU, Railway pool and email-provider throughput before relying on the local timing estimates.

## Controlled local results

The compiled test served the actual Express routes on one loopback IP. It used real bcrypt at cost 12, disposable in-memory storage, a mocked mailer capturing one-time tokens and mocked Google verification. The Google fixture seeded explicit account links so that successful credential exchange exercised the existing linked-login path. No real mail, Google endpoint or hosted database was called. This measures application behavior and CPU work. It does not measure MySQL lock contention, provider latency or Render capacity.

| Stage | Concurrent clients | Successful / rejected | Requests/s | Median | p95 | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Register | 100 | 100 / 0 | 13.30 | 3886 ms | 7136 ms | 7471 ms |
| Resend verification | 100 | 100 / 0 | 742.36 | 123 ms | 128 ms | 129 ms |
| Verify email | 100 | 100 / 0 | 338.35 | 274 ms | 286 ms | 286 ms |
| Password login | 10 | 10 / 0 | 11.61 | 582 ms | 860 ms | 860 ms |
| Password login | 25 | 25 / 0 | 12.55 | 1139 ms | 1742 ms | 1990 ms |
| Password login | 50 | 50 / 0 | 13.38 | 2017 ms | 3482 ms | 3731 ms |
| Password login | 100 | 100 / 0 | 13.77 | 3769 ms | 6945 ms | 7254 ms |
| Google challenge | 100 | 100 / 0 | 864.66 | 99 ms | 109 ms | 110 ms |
| Linked Google sign-in | 100 | 100 / 0 | 235.92 | 411 ms | 416 ms | 416 ms |
| Request password reset | 100 | 100 / 0 | 1081.66 | 75 ms | 86 ms | 86 ms |
| Redeem password reset | 100 | 100 / 0 | 13.49 | 3865 ms | 7078 ms | 7404 ms |

Registration through the final password-login burst took about **22 seconds**. The extended workload, including Google and recovery and a follow-up login with the replaced password, took **30.1 seconds**. The local process used 113.4 aggregate CPU seconds across threads, with 70.6 MiB starting RSS, 122.3 MiB peak RSS and 51.1 MiB peak used heap. These samples include the client and fixture code in the test process.

The 38 targeted backend tests cover account failure isolation, concurrent successful and rejected credentials, normalized addresses, alias and forged-header handling, rotating identifiers, aggregate limits, queue saturation, bounded buckets, mail response equivalence, Google replay and the local inspector. Twelve desktop and mobile browser cases verified password and Google cooldown behavior and manual retry. TypeScript compilation and whitespace checks passed. The database-backed integration assertion was updated for the tighter Google proof budget. Docker's Linux engine was unavailable, so that disposable MySQL check could not run.

Local validation output is in `playwright-report/auth-campus-final.log` and `playwright-report/auth-campus-browser.log`.
