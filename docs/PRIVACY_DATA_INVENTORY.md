# Ritewheel Autos — Privacy Data Inventory

**Status:** Internal working inventory  
**Reviewed:** 30 November 2026  
**Purpose:** Source-backed record of the personal information the current product collects, where it is used, and who may receive it. This is not a substitute for a formal Record of Processing Activities (ROPA), DPIA, vendor DPA or legal review.

## 1. Processing map

| Data flow | Information involved | Location / system | Recipients | Current status |
|---|---|---|---|---|
| General enquiry | Name, email, phone, message, optional vehicle reference, source/status | PostgreSQL `Enquiry` | Authorised dealership staff; Vercel runtime and Neon as infrastructure providers | Live |
| Purchase interest | Name, email, phone, optional message, vehicle reference and an indicative vehicle-price snapshot | Stored as an `Enquiry` with source `PURCHASE_INTENT` in PostgreSQL | Authorised dealership staff; Vercel and Neon | Live |
| Test-drive request | Name, email, phone, vehicle reference, preferred date/time, optional notes, status | PostgreSQL `TestDriveRequest` | Authorised dealership staff; Vercel and Neon | Live |
| Vehicle sourcing request | Name, email, optional phone, requested make/model/trim/year, condition, budget/currency, mileage, specifications, preferred location and notes | PostgreSQL `SourcingRequest` | Authorised dealership staff; Vercel and Neon | Live |
| Guest saved vehicles | Vehicle slugs selected by the visitor | Browser `localStorage` key `ritewheel.garage.saved.v1` | Visitor's browser; no automatic server sync | Live |
| Guest comparisons | Up to three vehicle slugs | Browser `localStorage` key `ritewheel.compare.v1` | Visitor's browser; no automatic server sync | Live |
| AI Concierge conversation | User text and prior messages needed to continue; tool results may include inventory details | Sent to the Vercel server, then to the configured model provider; up to 24 recent messages are stored in browser `sessionStorage` after email/phone-pattern redaction | Configured NVIDIA NIM, OpenRouter or Groq provider; Vercel runtime | Live when a model provider is configured |
| Customer account | Email, password hash, verification/account state, login timestamps and customer link | PostgreSQL `CustomerAccount` | Authorised application service; Vercel and Neon | Code exists; public authentication disabled |
| Customer sessions | Random session token in HttpOnly cookie; SHA-256 token hash, timestamps and expiry in PostgreSQL | Browser cookie and PostgreSQL `CustomerSession` | Browser and application service; Vercel and Neon | Code exists; public authentication disabled |
| Customer auth tokens | Purpose-bound verification/reset token; only token hash, purpose, expiry and consumption timestamp are persisted | PostgreSQL `CustomerAuthToken`; raw token is used in the email link | Application service; intended Resend email provider | Code exists; production email not configured |
| Customer Garage/comparison/preferences | Saved vehicle IDs, comparison vehicles, makes/body types, budget/currency, transmission, fuel and intended use | PostgreSQL account-backed tables | Customer and authorised application service; Vercel and Neon | Code exists; account gate disabled |
| Rate-limit identifiers | IP-derived or email-derived keys; HMAC-hashed before request to Redis using Upstash token | Vercel runtime and Upstash Redis | Upstash | Live; Preview connectivity tested |
| Administrator identity | Name/email, scrypt password hash, active/role state, session token hash | PostgreSQL `AdminUser` and `AdminSession` | Authorised dealership administrator; Vercel and Neon | Live |
| Administrator audit | Admin actor ID, action, entity type/ID, optional metadata and timestamp | PostgreSQL `AdminAuditLog` | Authorised dealership administrators; Vercel and Neon | Schema exists; map actual event coverage before publication |

## 2. Notes on collection and storage

### Guest and request flows

- Anonymous visitors can browse public inventory.
- Enquiry, purchase-interest, test-drive and sourcing forms collect contact details to enable the dealership to respond.
- The API validates request bodies and stores the accepted details in PostgreSQL.
- Public forms do not collect card or bank payment credentials. Do not invite users to put payment details into free-text fields.

### AI Concierge

- The browser retains up to 24 recent chat messages in tab-scoped session storage; message text is passed through email/phone-pattern redaction before storage.
- The server extracts recent user/assistant text, applies email and phone-pattern redaction, applies input limits, and sends it to the currently available configured model provider.
- The application can fail over to another configured provider after an early upstream failure. Therefore, more than one provider may receive a prompt during a failed/fallback request.
- The model is instructed not to request or send contact details, passwords, payment/card information or other sensitive personal information. The redactor is not comprehensive; contextual identifiers can remain.
- Current chat history is not stored in a Ritewheel database table. The handover design is customer-controlled and sends an edited summary through the normal enquiry flow, not an automatic full-transcript share.

### Customer accounts

- Customer authentication, email verification, customer sessions and account-backed Garage/preferences are implemented behind explicit rollout gates.
- Production Vercel currently has no `CUSTOMER_AUTH_ENABLED`, `CUSTOMER_AUTH_RETENTION_POLICY_APPROVED` or `CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED` entries. No public customer auth should be treated as active.
- The production sender identity and canonical `APP_URL` are not yet configured.

## 3. Processor and recipient register

| Provider | Data/function | Configuration evidence | Follow-up |
|---|---|---|---|
| Vercel | Hosts the web application and server routes; may process request and diagnostic metadata | Active deployment and project environment configuration | Confirm DPA, logs, retention, regions and support/access model |
| Neon | Managed PostgreSQL for customer, request, vehicle and admin records | Prisma PostgreSQL adapter and configured DB environment | Confirm branch/region, backups, retention, encryption-at-rest, DPA and restoration process |
| Upstash | Stores distributed rate-limit counters/keys | Redis REST URL/token as Vercel secret entries; Preview live `PING` passed | Test Production connection; confirm service region and retention |
| NVIDIA NIM | Receives prompts for model inference when selected | Provider endpoint in `lib/concierge-model.ts`; Production key entry exists | Verify model/provider data terms, retention, training/use, location and DPA |
| OpenRouter | Receives prompts for model routing/inference when selected | Provider endpoint in `lib/concierge-model.ts`; Production key entry exists | Verify provider routing behaviour, downstream model destination, data terms, location and DPA |
| Groq | Receives prompts for model inference when selected | Provider endpoint in `lib/concierge-model.ts`; Production key entry exists | Verify model/provider data terms, retention, training/use, location and DPA |
| Resend | Intended delivery of verification, password-reset and security emails | SDK adapter exists; no production `RESEND_API_KEY` or `EMAIL_FROM` in current Vercel inventory | Verify sender domain, DPA, location and retention before activation |

Do not list a processor as active for a data flow merely because a package is installed. Resend is currently an intended email processor; it is not an active sender flow while the customer-auth feature is disabled and email configuration is absent.

## 4. Browser storage and cookies

| Mechanism | Key/name | Content | Lifetime/behaviour |
|---|---|---|---|
| Local storage | `ritewheel.garage.saved.v1` | Guest saved vehicle slugs | Persists in that browser until removed or browser storage is cleared |
| Local storage | `ritewheel.compare.v1` | Up to three guest comparison slugs | Persists in that browser until removed or browser storage is cleared |
| Session storage | `ritewheel.concierge.session.v1` | Up to 24 recent redacted Concierge messages and associated chat parts | Scoped to the browser tab's session; cleared when the tab session ends or user starts a new conversation |
| Cookie | `ritewheel_admin_session` | Opaque admin session token | HttpOnly, SameSite=Lax, Secure in production; 12-hour maximum age |
| Cookie | `ritewheel_customer_session` | Opaque customer session token | HttpOnly, SameSite=Lax, Secure in production; designed for 30-day absolute / 7-day inactivity expiry; not issued while customer authentication is disabled |

The source scan did not identify an analytics or advertising-cookie SDK in the application root layout or package manifest. Re-check the deployed site, scripts, tags and any vendor-injected code before publishing a cookie notice.

## 5. Retention mapping

The retention policy approved by dealership management is in [DATA_RETENTION_POLICY.md](./DATA_RETENTION_POLICY.md).

| Data category | Proposed rule |
|---|---|
| Active customer request | Retain the minimum information needed to respond and complete the active purpose |
| Completed or abandoned enquiry/request | Delete or irreversibly anonymise no later than six calendar months after purpose completion where no other time-bound legal requirement applies; apply the GAID rule for a contract that does not materialise |
| Customer account after verified closure | Disable access immediately; revoke sessions/tokens; remove account-only saved data; remove usable credentials and login identifier from active use; retain only an appropriately pseudonymised reference where a real recordkeeping need exists |
| Completed-sale/tax books and records | Retain qualifying records for at least six years after the year of assessment to which the income relates; do not apply this to every profile or enquiry field |
| Legal hold | Retain only the minimum relevant data for the documented claim/hold, with restricted access and a review/end date |
| Backups | Actual schedule not yet confirmed; verify vendor backup lifecycle and ensure deletion instructions are re-applied after restore |

## 6. Open inventory questions

- [ ] Confirm the exact legal data controller and any joint controllers.
- [ ] Confirm database, runtime and Redis regions.
- [ ] Confirm AI provider routing, downstream model vendor and processing countries for the deployed configuration.
- [ ] Confirm DPA terms and data-subject-request support with every provider.
- [ ] Confirm Vercel and Neon logs/backups/retention and deletion propagation.
- [ ] Confirm whether production scripts inject any cookies, analytics or other tracking.
- [ ] Confirm where staff access is granted, reviewed and revoked, and which roles currently exist.
- [ ] Confirm whether future email, marketing or notification features will be enabled and what data they will process.
- [ ] Complete a formal Record of Processing Activities and assess whether any DPIA is required.
