# Ritewheel Autos — Security & Data Protection Baseline

**Status:** Internal engineering baseline  
**Snapshot date:** 30 November 2026  
**Scope:** Current `main` code at `13afa06011e0b889b5fcea0bad7f5de2007a8605`, selected Vercel configuration, and the Preview-only Upstash connectivity test run on 30 November 2026.

> This is an evidence-based engineering inventory, not a security certification, penetration-test report, legal opinion or promise that all planned controls are live. Keep the public Security page aligned with verified production behaviour.

## 1. Executive summary

Ritewheel has several meaningful application-level security controls: server-side password verification, database-backed administrator sessions, a separate customer-session design, password/token hashing, input validation, strict customer-auth mutation-origin checks and Upstash-backed rate limiting.

Important limits remain:

- Public customer authentication is **disabled**. The account UI and APIs exist behind explicit rollout gates.
- Upstash connectivity was live-tested from a dedicated Preview deployment and returned `PONG`. Production connectivity was not separately probed in this audit.
- The production sender domain, Resend configuration and canonical `APP_URL` are not configured.
- Customer account closure and personal-data deletion are policy-approved but not yet implemented as an end-to-end workflow.
- The privacy contact, data-subject request handling, backup schedule, vendor agreements, processing locations and cross-border transfer basis remain to be confirmed.
- The current admin identity check accepts the legacy `ADMIN` role. The planned Owner/Staff permission model is not complete.

## 2. Verified technical controls

### Password storage

| Identity type | Current implementation | Status |
|---|---|---|
| Existing dealership administrator | Node.js scrypt; per-password random 16-byte salt; N=16,384, r=8, p=1; 64-byte derived key | Implemented |
| Customer account | Argon2id; memory cost 19,456 KiB, time cost 2, parallelism 1; 16-byte random salt; 32-byte hash | Implemented in code; public customer authentication is disabled |

Passwords are not intentionally stored in plaintext. Customer hashes use PHC encoding. The existing administrator password format is separate and must not be silently rewritten as part of customer-auth work.

### Sessions and authentication tokens

- Administrator sessions use random opaque tokens. Only a SHA-256 token hash is stored in PostgreSQL.
- The administrator session cookie is `HttpOnly`, `SameSite=Lax`, `Secure` when `NODE_ENV=production`, scoped to `/`, and has a 12-hour maximum age.
- Customer sessions use a separate cookie and database table. The design stores only SHA-256 token hashes and enforces a 30-day absolute lifetime and a 7-day inactivity timeout.
- Customer verification and password-reset tokens are purpose-bound, expire, and are stored as hashes rather than raw tokens.
- Customer account access is limited in code to active, email-verified accounts.

**Activation note:** customer session helpers and APIs are merged, but the feature readiness gate is false in the current Vercel configuration. Do not imply that customers can currently register or sign in.

### Request validation and origin controls

- Public form endpoints validate request bodies with Zod, apply body-size limits and validate key fields and formats.
- Enquiry, purchase-interest, test-drive and sourcing forms have rate-limit policies and honeypot fields.
- Customer-auth mutation endpoints require an exact Origin match to the configured canonical `APP_URL`, reject missing/null Origin and check Fetch Metadata. They fail closed when the trusted app origin is not configured.
- The current anonymous guest form routes reject a present mismatched Origin, but their code does not reject a missing Origin header. This should be reviewed as a hardening task; do not describe every public route as having the customer-auth origin policy.
- Authenticated customer and admin data access is intended to be checked server-side, not trusted to UI visibility.

### Distributed rate limiting

- Ritewheel uses Upstash Redis and `@upstash/ratelimit` with sliding-window limits.
- The app HMAC-hashes rate-limit identifiers using the Upstash token before sending them to Redis.
- The SDK's ephemeral cache is disabled and its default fail-open timeout behaviour is disabled.
- In deployed production/preview, a missing credential or Redis failure is treated as unavailable and the protected request fails closed. A process-local fallback exists only for local development.
- Vercel environment inventory showed `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` as secret entries in both Production and Preview. Secret values were not retrieved or exposed.
- A temporary, isolated Preview route issued Redis `PING` and received HTTP 200 with `PONG`. The route was removed from the test branch after verification; the branch was reset to the unchanged `main` commit. The temporary Vercel share bypass was revoked.

**Not verified:** a production-environment Redis `PING` was not run.

### AI Concierge privacy controls

- The server limits incoming conversation size and message count.
- Common email-address and phone-number patterns are removed from user text before sending messages to a model provider and before writing chat text into browser session storage.
- The app does not persist Concierge conversations in a database in the current implementation.
- A recent, redacted client-side copy is stored in the current browser tab's session storage, up to 24 messages and a bounded serialized size.
- The system prompt tells the model not to request or send contact details, passwords, payment/card information or other sensitive personal information.
- Concierge inventory tools are read-only.
- Provider fallback is implemented. A prompt may be sent to a second configured provider if an earlier provider fails before it produces a usable response.

**Limit:** pattern-based email/phone redaction is best-effort. It does not guarantee removal of names, addresses, account numbers, or every identifier a user may type. Provider retention, training/use settings, DPA terms and processing locations have not been verified here.

### Error handling and secrets

- The Concierge provider error summary redacts common API-key and bearer-token patterns before logging.
- Environment variables for Redis, AI providers and database connection are treated as secrets in the Vercel inventory.
- The audit did not retrieve, copy or disclose secret values.
- No customer-auth rollout flags were enabled, and no provider settings were changed.

## 3. Data stores and service providers

| System | Role | Current evidence | Verification still required |
|---|---|---|---|
| Vercel | Web hosting, deployment and server runtime | Application deployed on Vercel | Runtime log fields/retention, support access, contracts and processing regions |
| Neon PostgreSQL | Main application database | Prisma PostgreSQL adapter and Production/Preview DB variables are configured | Actual region, backup schedule, retention, encryption-at-rest details, DPA and access controls |
| Upstash Redis | Distributed rate limiting | Secret entries exist for Production/Preview; Preview `PING` passed | Production connectivity; region, retention and contract settings |
| NVIDIA NIM | AI model inference | Provider integration and Production API-key entry exist | Prompt retention/use, region, DPA and contractual safeguards |
| OpenRouter | AI model routing/inference | Provider integration and Production API-key entry exist | Routing destination/model behaviour, prompt retention/use, region and DPA |
| Groq | AI model inference | Provider integration and Production API-key entry exist | Prompt retention/use, region, DPA and contractual safeguards |
| Resend | Customer transactional email | SDK adapter and typed email service exist | Not production-configured; sender verification, API key, DPA, retention and location remain pending |

The default AI provider order in code is NVIDIA, OpenRouter, then Groq; `RITEWHEEL_AI_PROVIDER_ORDER` can change the order. A successful response normally uses the first available provider, while an early provider failure can cause a fallback attempt. Confirm the actual deployed order and keys before final publication.

## 4. Account access and roles

- CustomerAccount, CustomerSession, CustomerAuthToken and customer-owned garage/preference tables exist in PostgreSQL.
- The customer-auth readiness gate requires all three flags to be explicitly true:
  - `CUSTOMER_AUTH_ENABLED`
  - `CUSTOMER_AUTH_RETENTION_POLICY_APPROVED`
  - `CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED`
- The gate also requires valid Resend settings, canonical `APP_URL`, and Upstash credentials.
- The Vercel audit found no entries for those three flags, `RESEND_API_KEY`, `EMAIL_FROM` or `APP_URL`. Customer auth therefore remains unavailable.
- The current `getCurrentAdmin()` path accepts an active admin with role `ADMIN`. The new Owner/Staff permission model still needs its own role migration, authorization matrix and tests.

## 5. Privacy design and data lifecycle

- Guest saved vehicles and comparisons are held in browser local storage.
- The AI Concierge's recent chat is held in browser session storage after pattern-based email/phone redaction; it is sent to the configured AI provider for responses and is not persisted to the current application database.
- Enquiry, purchase-interest, test-drive and sourcing request information is stored in PostgreSQL for dealership follow-up.
- Customer account-backed preferences, garage and comparisons are stored in PostgreSQL when the gated account experience is enabled.
- Customer closure policy is approved for implementation; no complete self-service or staff-operated deletion/anonymisation workflow has yet been verified.

See [PRIVACY_DATA_INVENTORY.md](./PRIVACY_DATA_INVENTORY.md) and [DATA_RETENTION_POLICY.md](./DATA_RETENTION_POLICY.md).

## 6. Controls not evidenced or not yet verified

Do not claim any of the following publicly until verified:

- End-to-end encryption or application-level encryption of database fields.
- Database encryption-at-rest settings, key ownership or key rotation.
- MFA for administrators or customers.
- Independent penetration testing, vulnerability assessment or security certification.
- Fully implemented Owner/Staff least-privilege permissions.
- A working customer data access/export/erasure request workflow.
- A production customer account closure/deletion workflow.
- Verified backup retention and deletion propagation.
- A tested incident-response and breach-notification process.
- Verified data-processing agreements and cross-border transfer safeguards for each provider.
- A completed privacy impact assessment or NDPC registration/filing status.
- A cookie banner or consent-management implementation for non-essential trackers.

The source scan did not find an analytics/advertising SDK in the root layout or package manifest. This is not a substitute for checking all deployed scripts, vendor injection and hosting-level analytics.

## 7. Launch checklist

### Privacy and legal
- [ ] Confirm the legal controller name, address and privacy contact.
- [ ] Approve purpose-by-purpose lawful bases and any legitimate-interest assessment.
- [ ] Verify provider/subprocessor agreements and permitted data uses.
- [ ] Complete cross-border transfer assessment and list actual processing locations.
- [ ] Verify database and platform backup/log retention.
- [ ] Implement and test data-subject-rights request handling.
- [ ] Implement account closure, token/session revocation, anonymisation/deletion and audit-safe tombstones.
- [ ] Review cookie/tracking behaviour and consent requirements.
- [ ] Obtain Nigerian privacy/legal review of the public Privacy Policy.

### Technical security
- [ ] Run a production Redis connectivity probe without exposing credentials or touching customer records.
- [ ] Configure and verify Ritewheel's own sender domain, Resend credentials and sender identity.
- [ ] Set canonical HTTPS `APP_URL` independently for Production and Preview.
- [ ] Test customer-auth exact-Origin and Fetch Metadata checks on the final intended origins.
- [ ] Review missing-Origin handling on anonymous mutation endpoints.
- [ ] Complete Owner/Staff authorization migration and tests.
- [ ] Verify database encryption, backup and recovery settings with Neon.
- [ ] Perform an independent application security review before public customer authentication.
- [ ] Keep all customer-auth rollout flags disabled until the preceding checks pass and release approval is explicit.

## 8. Evidence sources

- Repository source files: `lib/admin-auth.ts`, `lib/admin-password.ts`, `lib/customer-auth.ts`, `lib/customer-password.ts`, `lib/customer-auth-feature-core.ts`, `lib/customer-auth-origin.ts`, `lib/rate-limit.ts`, `lib/concierge-model.ts`, `lib/concierge-tools.ts`, `app/api/concierge/route.ts`, public form route handlers and `components/concierge/concierge-workspace.tsx`.
- Vercel project environment inventory, checked without exposing secret values on 30 November 2026.
- Preview-only Upstash Redis `PING` result, HTTP 200 / `PONG`, 30 November 2026.
- Production customer-auth readiness audit in [Release 2 issue #31](https://github.com/emaklr/ritewheel-autos/issues/31).
