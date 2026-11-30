# Ritewheel Autos — Customer Data Retention & Account Closure Policy

**Status:** Product policy approved by dealership owner on 30 November 2026; engineering implementation pending  
**Scope:** CustomerAccount, Customer CRM records, enquiries, purchase-interest records, test-drive requests, sourcing requests, account-backed saved vehicles, comparisons, preferences, authentication sessions/tokens, and related audit references.

> This approval records the dealership's product/engineering retention decision. It is not a legal opinion or confirmation that all Nigerian statutory obligations, vendor contracts or backup arrangements have been verified. Have the final policy reviewed by the dealership's Nigerian privacy adviser/DPO and accountant.

## 1. Principles

1. Keep personal data only while there is a documented, lawful purpose.
2. Separate customer login credentials from legitimate CRM, sales and tax records.
3. Closing an account does not automatically authorise deletion of every dealership record, and retaining a required business record does not authorise keeping a usable customer login.
4. Remove or anonymise information when the purpose has ended and no other lawful basis or time-bound obligation applies.
5. Retain the minimum fields needed for a specific legal claim or legal obligation, restrict access, and review the hold.
6. Do not use retained records for unrelated marketing or personalisation.

## 2. Verified account-closure request

When a customer requests closure:

1. **Verify the requester.** Use a proportionate verification step that demonstrates control of the account. Do not disclose account details to an unverified requester.
2. **Disable access promptly.** Mark the account unavailable for sign-in and protected customer features.
3. **Revoke active access.** Revoke all database-backed customer sessions and outstanding verification/reset tokens. Clear the active browser cookie where the requester is signed in.
4. **Remove account-only data.** Delete the customer's saved vehicles, comparisons and editable vehicle preferences. Apply the same rule to future account-only features, such as saved recommendations or conversations, if implemented.
5. **Remove credentials from active use.** No usable password hash, login credential or active email-verification/reset token should remain available for authentication.
6. **Separate CRM data.** Review linked enquiries, purchase-interest records, test-drive requests and sourcing requests under Section 3. Do not automatically erase records that are still needed for a genuine active request or a specific legal obligation.
7. **Preserve minimal audit evidence.** Keep only a non-identifying or appropriately pseudonymised closure record necessary to prove the request and action taken. Restrict access.
8. **Confirm completion.** Tell the customer what was closed, what was erased/anonymised, and what remains with the reason and review period.

### Schema/implementation constraint

The current schema makes `CustomerAccount.email` and `passwordHash` required, and `CustomerIdentityAuditEvent` references the account with `onDelete: Restrict`. A blind hard-delete can therefore fail or damage the audit trail. Engineering must design a safe closure/anonymisation state (including a non-reusable login identifier and unusable credential value or a reviewed schema change) and preserve the minimum necessary audit reference. Do not implement deletion by leaving a usable password hash or by fabricating a normal customer email.

## 3. CRM request records

### While a request is active

Keep only the contact and request information needed to respond, arrange the requested service, record actual dealership actions and resolve the customer's request.

### After the purpose is complete

Where no other time-bound legal obligation applies, delete or irreversibly anonymise personal data no later than six calendar months after the original processing purpose has been accomplished. The system owner must record the purpose-completion date used for the retention calculation.

Where a contract does not materialise, apply the GAID's specific requirement to destroy related personal data within six months unless a justifiable archive is needed for a future legal claim.

### Conflicting or ambiguous records

- Do not merge Customer records merely because names, phone numbers or emails look similar.
- Do not overwrite existing Customer/request ownership during account closure.
- Shared-email and duplicate-customer cases remain restricted for staff review.
- Preserve non-personal vehicle/inventory records and operational facts where they remain necessary and lawful.

## 4. Completed-sale, accounting and tax records

Keep only the books or records that actually fall within the applicable tax-record obligation. Section 31(5) of the Nigeria Tax Administration Act 2025 requires a book or record required under that section to be kept for at least six years after the year of assessment in which the income relates.

This is a narrow exception. It does **not** create a blanket six-year retention period for passwords, sessions, browser storage, preferences, every enquiry, or all personal data linked to a customer.

The dealership accountant/tax adviser must identify the qualifying record set, fields, retention start date and any separate accounting/consumer obligations before production implementation.

## 5. Legal claims, audit and due-diligence holds

A specific legal claim, audit or due-diligence need may justify retaining a limited record beyond the ordinary purpose-based period.

Every hold must document:
- the claim, audit or legal reason;
- the data and records in scope;
- the person responsible for the hold;
- access restrictions and approved users;
- the date for review; and
- the event that ends the hold.

Do not use a speculative “might be useful later” rationale. At the end of the hold, resume the normal deletion/anonymisation process.

## 6. Processing target

The dealership's internal target is to complete a verified account-closure request within **30 calendar days**. This is an operational service target, not a representation that Nigerian law sets a universal 30-day deadline for every type of request.

Requests to access, correct, restrict or object to processing must be handled under a separate rights-request process and should not be delayed until account closure.

## 7. Backups and restored data

The current Vercel/Neon backup retention schedule has not been verified as part of this policy approval.

Before describing backup deletion to customers or enabling account closure:
1. Obtain the actual database backup and point-in-time recovery retention schedule.
2. Identify what a deletion/anonymisation request can remove immediately and what may remain in protected backups until scheduled expiry.
3. Restrict backup access and prohibit ordinary application use of backup copies.
4. After any restoration, re-apply deletion/anonymisation instructions before restored data returns to normal operational use.
5. Document exceptions, restore events and the time at which backup copies expire.

Do not invent or publish a backup deletion interval until the vendor configuration and contract are checked.

## 8. Implementation requirements

- [ ] Add a verified account-closure request path with authentication or equivalent ownership verification.
- [ ] Revoke all CustomerSession rows and CustomerAuthToken rows immediately upon closure.
- [ ] Delete SavedVehicle, CustomerComparisonVehicle and CustomerVehiclePreference data for the closed account.
- [ ] Choose a schema-safe anonymised tombstone strategy that respects CustomerIdentityAuditEvent's foreign key.
- [ ] Keep CRM request records only under the specific active-purpose, tax or documented legal-hold rules above.
- [ ] Persist purpose-completion date or another auditable retention anchor for each relevant CRM record.
- [ ] Implement a scheduled/manual retention review and a safe deletion/anonymisation operation with dry-run and audit trail.
- [ ] Ensure deletion jobs are idempotent and do not merge or rewrite unrelated Customer records.
- [ ] Verify backup/restore deletion propagation.
- [ ] Test closure, concurrent sessions, token revocation, duplicate/shared email cases, legal holds and retention expiry.
- [ ] Add the customer-facing closure explanation and publish the Privacy Policy only after legal/contact/vendor reviews.

## 9. Legal reference points

- **Nigeria Data Protection Act 2023:** section 24 (purpose, data minimisation, storage limitation, security and accountability), section 27 (privacy-policy information), sections 34–38 (data-subject rights), sections 39–40 (security and breach obligations), and sections 41–43 (cross-border transfers).
- **NDPC General Application and Implementation Directive 2025:** Article 21(2) (six-month destruction rule where a contract does not materialise, subject to a justifiable legal-claim archive); Article 49(3)–(4) (six-calendar-month storage-limit period after purpose completion where no time-bound obligation applies, with limited legal-claim/due-diligence retention).
- **Nigeria Tax Administration Act 2025:** section 31(5), minimum six-year retention for qualifying books or records after the relevant year of assessment.

Official sources:
- [Nigeria Data Protection Act 2023 (official gazette PDF)](https://cert.gov.ng/ngcert/resources/Nigeria_Data_Protection_Act_2023.pdf)
- [NDPC General Application and Implementation Directive 2025 (PDF)](https://ndpc.gov.ng/wp-content/uploads/2025/03/NDP-ACT-GAID-2025-MARCH-20TH.pdf)
- [Nigeria Tax Administration Act 2025 (National Assembly PDF)](https://nass.gov.ng/documents/download/11250)
