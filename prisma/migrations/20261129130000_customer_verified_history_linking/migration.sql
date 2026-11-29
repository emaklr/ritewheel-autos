CREATE TYPE "CustomerIdentityAuditEventType" AS ENUM (
  'GUEST_HISTORY_LINKED',
  'GUEST_HISTORY_REVIEW_REQUIRED'
);

CREATE TYPE "CustomerIdentityRequestType" AS ENUM (
  'ENQUIRY',
  'TEST_DRIVE',
  'SOURCING_REQUEST'
);

CREATE TYPE "CustomerIdentityReviewReason" AS ENUM (
  'MULTIPLE_CUSTOMER_RECORDS',
  'ACCOUNT_CUSTOMER_MISMATCH',
  'CUSTOMER_EMAIL_MISMATCH',
  'REQUEST_ALREADY_LINKED_ELSEWHERE'
);

CREATE TABLE "CustomerIdentityAuditEvent" (
  "id" TEXT NOT NULL,
  "customerAccountId" TEXT NOT NULL,
  "eventType" "CustomerIdentityAuditEventType" NOT NULL,
  "requestType" "CustomerIdentityRequestType" NOT NULL,
  "requestId" TEXT NOT NULL,
  "reason" "CustomerIdentityReviewReason",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerIdentityAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerIdentityAuditEvent_account_event_request_key"
ON "CustomerIdentityAuditEvent"("customerAccountId", "eventType", "requestType", "requestId");

CREATE INDEX "CustomerIdentityAuditEvent_account_createdAt_idx"
ON "CustomerIdentityAuditEvent"("customerAccountId", "createdAt");

CREATE INDEX "CustomerIdentityAuditEvent_event_createdAt_idx"
ON "CustomerIdentityAuditEvent"("eventType", "createdAt");

ALTER TABLE "CustomerIdentityAuditEvent"
ADD CONSTRAINT "CustomerIdentityAuditEvent_customerAccountId_fkey"
FOREIGN KEY ("customerAccountId") REFERENCES "CustomerAccount"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
