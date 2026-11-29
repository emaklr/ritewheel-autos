import "server-only";

import {
  normalizeHistoryLinkEmail,
  planCustomerHistoryLinking,
  type CustomerIdentityRequestType,
  type CustomerIdentityReviewReason,
} from "./customer-history-link-core";

type IdentityAuditEventType = "GUEST_HISTORY_LINKED" | "GUEST_HISTORY_REVIEW_REQUIRED";

interface CustomerEmailRow {
  id: string;
  email: string | null;
  emailNormalized: string | null;
}

interface GuestRequestRow {
  requestType: CustomerIdentityRequestType;
  id: string;
  customerId: string | null;
  requestEmail: string;
}

interface IdentityAuditEventInput {
  customerAccountId: string;
  eventType: IdentityAuditEventType;
  requestType: CustomerIdentityRequestType;
  requestId: string;
  reason: CustomerIdentityReviewReason | null;
}

interface CustomerHistoryLinkTransaction {
  $queryRawUnsafe<T = unknown>(query: string, ...values: string[]): Promise<T>;
  enquiry: {
    updateMany(args: {
      where: { id: { in: string[] }; customerId: null };
      data: { customerId: string };
    }): Promise<{ count: number }>;
  };
  testDriveRequest: {
    updateMany(args: {
      where: { id: { in: string[] }; customerId: null };
      data: { customerId: string };
    }): Promise<{ count: number }>;
  };
  sourcingRequest: {
    updateMany(args: {
      where: { id: { in: string[] }; customerId: null };
      data: { customerId: string };
    }): Promise<{ count: number }>;
  };
  customerIdentityAuditEvent: {
    createMany(args: {
      data: IdentityAuditEventInput[];
      skipDuplicates: true;
    }): Promise<{ count: number }>;
  };
}

const customerMatchesSql = `
  SELECT "id", "email", "emailNormalized"
  FROM "Customer"
  WHERE LOWER(BTRIM(COALESCE("email", ''))) = $1
     OR LOWER(BTRIM(COALESCE("emailNormalized", ''))) = $1
  ORDER BY "id" ASC
`;

const guestRequestsSql = `
  SELECT 'ENQUIRY'::text AS "requestType", "id", "customerId", "email" AS "requestEmail"
  FROM "Enquiry"
  WHERE LOWER(BTRIM("email")) = $1
  UNION ALL
  SELECT 'TEST_DRIVE'::text AS "requestType", "id", "customerId", "email" AS "requestEmail"
  FROM "TestDriveRequest"
  WHERE LOWER(BTRIM("email")) = $1
  UNION ALL
  SELECT 'SOURCING_REQUEST'::text AS "requestType", "id", "customerId", "email" AS "requestEmail"
  FROM "SourcingRequest"
  WHERE LOWER(BTRIM("email")) = $1
`;

/**
 * Link only unclaimed requests whose normalized contact email matches a verified
 * account and whose CRM Customer is the sole unambiguous matching record.
 * Every link/review decision is recorded in the same transaction as verification.
 */
export async function linkVerifiedCustomerHistory(
  tx: CustomerHistoryLinkTransaction,
  input: {
    customerAccountId: string;
    accountCustomerId: string;
    verifiedEmail: string;
  },
): Promise<{ linked: number; flaggedForReview: number }> {
  const email = normalizeHistoryLinkEmail(input.verifiedEmail);
  if (!email) throw new TypeError("A verified customer email is required.");

  const [customers, requests] = await Promise.all([
    tx.$queryRawUnsafe<CustomerEmailRow[]>(customerMatchesSql, email),
    tx.$queryRawUnsafe<GuestRequestRow[]>(guestRequestsSql, email),
  ]);

  const decision = planCustomerHistoryLinking({
    verifiedEmail: email,
    accountCustomerId: input.accountCustomerId,
    customers,
    requests,
  });

  const requestTypes: CustomerIdentityRequestType[] = [
    "ENQUIRY",
    "TEST_DRIVE",
    "SOURCING_REQUEST",
  ];

  for (const requestType of requestTypes) {
    const ids = decision.toLink
      .filter((request) => request.requestType === requestType)
      .map((request) => request.id);
    if (ids.length === 0) continue;

    const updateArgs = {
      where: { id: { in: ids }, customerId: null },
      data: { customerId: input.accountCustomerId },
    };
    const result = requestType === "ENQUIRY"
      ? await tx.enquiry.updateMany(updateArgs)
      : requestType === "TEST_DRIVE"
        ? await tx.testDriveRequest.updateMany(updateArgs)
        : await tx.sourcingRequest.updateMany(updateArgs);

    // Under Serializable isolation a concurrent association aborts this
    // verification transaction. A retry will re-read and flag the conflict.
    if (result.count !== ids.length) {
      throw new Error("Customer history changed concurrently; verification must be retried.");
    }
  }

  const events: IdentityAuditEventInput[] = [
    ...decision.toLink.map((request) => ({
      customerAccountId: input.customerAccountId,
      eventType: "GUEST_HISTORY_LINKED" as const,
      requestType: request.requestType,
      requestId: request.id,
      reason: null,
    })),
    ...decision.review.map(({ request, reason }) => ({
      customerAccountId: input.customerAccountId,
      eventType: "GUEST_HISTORY_REVIEW_REQUIRED" as const,
      requestType: request.requestType,
      requestId: request.id,
      reason,
    })),
  ];

  if (events.length > 0) {
    await tx.customerIdentityAuditEvent.createMany({
      data: events,
      skipDuplicates: true,
    });
  }

  return {
    linked: decision.toLink.length,
    flaggedForReview: decision.review.length,
  };
}
