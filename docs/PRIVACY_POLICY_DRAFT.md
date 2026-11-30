# Ritewheel Autos Privacy Policy

**Status:** Internal draft — not published  
**Draft version:** 0.1  
**Prepared:** 30 November 2026  
**Owner:** Ritewheel dealership management  
**Review required:** Nigerian data-protection adviser/DPO and dealership legal counsel

> This file is a working draft for the future public `/privacy` page. It is intentionally not linked from the live site. Do not publish it until every `[REVIEW REQUIRED]` item is completed and the actual deployed configuration has been rechecked.

## 1. Who is responsible for your information?

Ritewheel Autos is operated by **Ritewheel Autos** (registered business name, as confirmed by the business owner), based in **Lagos, Nigeria** (referred to as “Ritewheel”, “we”, “us” or “our”).

For privacy questions or requests, contact **[REVIEW REQUIRED: dedicated privacy email address]** or write to **[REVIEW REQUIRED: postal address]**.

The operating company—not the website developer or hosting provider—must be identified as the data controller in the final notice. Confirm whether another group company, dealership, franchise or joint controller also determines why and how customer information is used.

## 2. Information we collect

The information depends on how you use Ritewheel.

### Information you send to the dealership

When you submit a form, we may collect:

- **General enquiries:** your name, email address, phone number, message, and the vehicle you ask about (if any).
- **Purchase-interest requests:** your name, email address, phone number, optional message, and the vehicle you are interested in. A purchase-interest request is not an order, reservation or payment.
- **Test-drive requests:** your name, email address, phone number, vehicle, preferred date and time, and optional notes. A request is not a confirmed appointment until the dealership confirms it.
- **Vehicle-sourcing requests:** your name, email address, optional phone number, requested make/model/trim, year range, condition, budget and currency, mileage preference, required specifications, preferred location and optional notes.

Please do not put passwords, payment-card details, identity-document numbers or other highly sensitive information in a free-text message.

### Customer account information

Ritewheel has customer-account code for account registration, verification, login, password recovery, account security, saved vehicles, comparisons and vehicle preferences. **Public customer authentication is currently disabled.** Account creation, customer sessions and account-backed features must not be represented as currently available until the launch gates are completed and the feature is deliberately enabled.

When customer accounts are enabled, the account system is designed to process an email address, password hash, verification status, account status, login/security timestamps, session records and customer preferences. Raw session tokens and verification/reset tokens are not intended to be stored in the database; their hashes are stored instead.

### Information stored in your browser

Some guest features use browser storage:

- Guest saved vehicles and comparisons are stored in your browser's local storage. They are not automatically synchronised to the dealership database. You can remove them using the feature controls or clear the site's browser storage.
- The AI Concierge keeps a limited recent conversation history in the current browser tab's session storage so the conversation can survive navigation within that tab. The current implementation keeps up to 24 messages and removes common email and phone-number patterns before writing text to that browser storage.

Browser storage is different from a server-side customer account. Clearing browser/site data can remove these guest-only items.

### Technical and security information

The application uses request metadata, including an IP-derived identifier, to apply abuse-prevention and rate limits. Before a rate-limit identifier is sent to Upstash Redis, the application HMAC-hashes it using the Redis token. Hosting and infrastructure providers may also process connection, request, device and diagnostic metadata as part of operating and securing their services. The precise provider log fields and retention periods must be confirmed before publication.

## 3. Why we use information

Depending on the feature, we use information to:

- Respond to questions and purchase-interest requests.
- Review and arrange test-drive requests.
- Evaluate and respond to vehicle-sourcing requests.
- Operate and protect the website, prevent abuse and troubleshoot failures.
- Show inventory, compare vehicles and remember guest selections in your browser.
- Provide the AI Concierge when it is available.
- Create and operate customer accounts and account-backed features after customer authentication is enabled.
- Keep records that the dealership is legally required to maintain and establish, exercise or defend legal claims where justified.

We do not treat an enquiry as permission to reserve a vehicle, confirm a test drive, lock a price or collect payment.

## 4. Legal bases

The final policy must map each processing purpose to a lawful basis selected by the dealership after reviewing the actual facts. The current working map is:

- **Steps requested before a possible purchase or service:** processing may be necessary to respond to your request or take steps at your request before entering into a contract.
- **Account and service operations:** processing may be necessary to provide the account feature you request.
- **Security and abuse prevention:** the dealership may rely on legitimate interests only after documenting that assessment and ensuring those interests do not override your rights.
- **Legal and tax records:** processing may be necessary to comply with a specific legal obligation.
- **Optional analytics, marketing or non-essential tracking:** do not enable or rely on these without separately establishing the lawful basis and, where required, obtaining valid consent.

A privacy notice is not itself consent. Where consent is the appropriate basis, it must be requested separately, clearly and affirmatively. **[REVIEW REQUIRED: approve a purpose-by-purpose lawful-basis map and legitimate-interest assessment where relevant.]**

## 5. AI Concierge

When you use the AI Concierge, the message content needed to answer you is sent from Ritewheel's server to the model provider configured for the application. The current integration supports NVIDIA NIM, OpenRouter and Groq. The application tries providers in a configured order and may try another configured provider when an earlier provider fails before it produces a usable response.

The server removes common email-address and phone-number patterns before sending message text to a model provider. This is a best-effort filter, not a guarantee that every identifying detail is removed. Names, addresses and other contextual details may remain in free text. Do not submit sensitive personal information, passwords, payment details or identity numbers to the Concierge.

The current Concierge conversation is not written to a Ritewheel chat-history table in the database. A limited, redacted recent copy is held in the browser tab's session storage. The Concierge uses read-only inventory tools; it does not make a purchase, reserve a vehicle, confirm a test drive or submit a contact form for you. Any handover to dealership staff must be initiated by you through the normal contact flow.

**[REVIEW REQUIRED before publication]** Confirm the current privacy terms, retention settings, training/use settings, processing locations and contractual safeguards for each AI provider that may receive prompts. Do not promise that providers do not retain or use prompts unless the applicable account terms and settings have been verified.

## 6. Who may receive information?

Information may be made available to authorised dealership personnel who need it to respond to a request or operate the dealership. It may also be processed by service providers supporting Ritewheel:

| Provider/category | Current role | Status |
|---|---|---|
| Vercel | Application hosting, deployment and server runtime | Active |
| Neon | Managed PostgreSQL database | Active |
| Upstash | Redis-backed rate limiting and abuse prevention | Active |
| NVIDIA NIM | AI model inference for the Concierge | Configured provider; may receive prompts |
| OpenRouter | AI model routing/inference for the Concierge | Configured provider; may receive prompts |
| Groq | AI model inference for the Concierge | Configured provider; may receive prompts |
| Resend | Transactional email for customer verification/recovery | Code integration exists, but production sender configuration is not complete and customer email flows are not enabled |

We do not currently operate an online checkout or collect payment-card details through the inspected Release 2 flows. A purchase-interest form records an enquiry; it does not process a payment.

**[REVIEW REQUIRED]** Confirm all vendors and subprocessors, execute/review required data-processing agreements, identify the data each receives, confirm retention/deletion controls, and document the relevant country or region.

## 7. International processing

Some infrastructure and AI providers may process information outside Nigeria. We must identify the actual processing locations and document an appropriate lawful transfer basis and safeguards under the Nigeria Data Protection Act before making a definitive public statement about countries or transfer mechanisms.

**[REVIEW REQUIRED: complete the cross-border data-transfer assessment for Vercel, Neon, Upstash, NVIDIA NIM, OpenRouter, Groq and Resend before publication.]**

## 8. How long we keep information

We keep information only for as long as it is needed for its stated purpose or another documented lawful basis.

Ritewheel has approved the following internal retention policy for implementation:

- When an account closure request has been verified, access is disabled and active sessions and outstanding authentication tokens are revoked.
- Account-only saved vehicles, comparisons and preferences are removed when the account closes.
- Customer requests are kept while genuinely needed to handle an active enquiry, test drive, sourcing request or other documented dealership purpose. When that purpose is complete, personal data is deleted or irreversibly anonymised no later than six calendar months afterwards where no other time-bound legal obligation applies.
- Where a proposed contract does not materialise, related personal data is destroyed within six months unless a justifiable legal-claim archive is required.
- Only books and records that fall within the relevant tax-record obligation are kept for at least six years after the year of assessment to which the income relates.
- A specific legal claim, audit or due-diligence hold may justify retaining the minimum necessary information for the documented period of that hold. Access is restricted, and the data is reviewed when the hold ends.

The dealership's internal operational target is to complete a verified closure request within 30 calendar days. This is an internal service target, not a statement that every request has a universal statutory 30-day deadline.

The final public notice must also explain the actual backup-retention schedule. That schedule has not yet been verified.

See [DATA_RETENTION_POLICY.md](./DATA_RETENTION_POLICY.md) for the implementation rules.

## 9. How we protect information

The application currently includes password hashing, database-backed session checks for the dealership administrator, secure cookie attributes, request validation and distributed rate limiting. The customer-account design adds Argon2id password hashing, hashed session/token storage, short-lived authentication tokens, strict request-origin checks and fail-closed rate limiting; customer authentication remains disabled until its launch prerequisites pass.

No system can be described as perfectly secure. See [SECURITY_AND_DATA_PROTECTION.md](./SECURITY_AND_DATA_PROTECTION.md) for the current controls, limitations and outstanding verification work. Do not publish claims of end-to-end encryption, a security certification, MFA, a completed penetration test or verified encryption-at-rest settings unless independently established.

## 10. Your privacy rights

Subject to applicable law and relevant exceptions, you may have rights to:

- Ask whether we process your personal information and request access to it.
- Request correction of inaccurate or incomplete information.
- Request erasure or restriction of processing.
- Object to processing in relevant circumstances, including direct marketing.
- Withdraw consent where processing is based on consent.
- Request data portability where the statutory conditions apply.
- Raise concerns about significant decisions made solely by automated processing and seek applicable safeguards and human involvement.

To exercise a right, contact **[REVIEW REQUIRED: privacy contact email]** and describe the request. We may ask for proportionate information to verify your identity and protect another person's information. The dealership should respond without unreasonable delay and explain any lawful reason it cannot fully comply.

You may also lodge a complaint with the Nigeria Data Protection Commission (NDPC): https://ndpc.gov.ng/.

**[REVIEW REQUIRED]** Establish and test an internal data-subject-request workflow, assign an owner, define identity-verification steps, and publish a working privacy contact before launch.

## 11. Cookies and similar technologies

The current source review did not identify an analytics or advertising-cookie SDK. The application does use browser local storage and session storage as described above, and authentication uses essential session cookies for protected staff access. Customer session cookies are part of the account design but are not issued while customer authentication is disabled.

Any non-essential cookies or similar tracking technologies added later must be assessed and presented with the required clear information and consent controls. Re-audit the deployed site and all third-party scripts before publishing a cookie statement.

## 12. Changes to this policy

We may update this notice when the product, vendors, processing purposes or applicable requirements change. The final page should show its effective date and a clear summary of material changes.

---

## Publication blockers

Do not publish this draft until all of the following are resolved:

- [ ] Confirm the legal entity that operates Ritewheel and whether **Lagos, Nigeria** is sufficient for the registered/business address or a fuller street/postal address must be listed.
- [ ] Confirm the privacy contact email and postal/contact details.
- [ ] Confirm the lawful basis for each purpose, including a legitimate-interest assessment where used.
- [ ] Complete vendor/subprocessor and data-processing agreement review.
- [ ] Complete cross-border transfer assessment and list applicable processing locations.
- [ ] Confirm backup retention, infrastructure logging and deletion behaviour.
- [ ] Implement a data-subject-rights request workflow and customer account closure workflow.
- [ ] Confirm whether any cookie/tracking scripts exist in the production deployment.
- [ ] Review the public wording with a Nigerian data-protection adviser/DPO and legal counsel.
- [ ] Reconcile this notice against the live code, Vercel configuration and vendor contracts immediately before release.
