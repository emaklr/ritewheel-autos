export type CustomerIdentityRequestType =
  | "ENQUIRY"
  | "TEST_DRIVE"
  | "SOURCING_REQUEST";

export type CustomerIdentityReviewReason =
  | "MULTIPLE_CUSTOMER_RECORDS"
  | "ACCOUNT_CUSTOMER_MISMATCH"
  | "CUSTOMER_EMAIL_MISMATCH"
  | "REQUEST_ALREADY_LINKED_ELSEWHERE";

export interface CustomerIdentityCustomerMatch {
  id: string;
  email: string | null;
  emailNormalized: string | null;
}

export interface CustomerIdentityRequestMatch {
  requestType: CustomerIdentityRequestType;
  id: string;
  customerId: string | null;
  requestEmail: string;
}

export interface CustomerHistoryLinkDecision {
  toLink: CustomerIdentityRequestMatch[];
  review: Array<{
    request: CustomerIdentityRequestMatch;
    reason: CustomerIdentityReviewReason;
  }>;
}

/** Provider-agnostic email normalization used only for exact identity matching. */
export function normalizeHistoryLinkEmail(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

/**
 * Build a conservative guest-history linking plan. Names, phones, IP addresses
 * and browser state are deliberately excluded from identity matching.
 */
export function planCustomerHistoryLinking(input: {
  verifiedEmail: string;
  accountCustomerId: string;
  customers: readonly CustomerIdentityCustomerMatch[];
  requests: readonly CustomerIdentityRequestMatch[];
}): CustomerHistoryLinkDecision {
  const email = normalizeHistoryLinkEmail(input.verifiedEmail);
  if (!email) throw new TypeError("A verified customer email is required.");
  if (!input.accountCustomerId.trim()) {
    throw new TypeError("A customer record ID is required.");
  }

  const matchingCustomers = input.customers.filter((customer) =>
    normalizeHistoryLinkEmail(customer.email) === email ||
    normalizeHistoryLinkEmail(customer.emailNormalized) === email
  );

  let groupProblem: CustomerIdentityReviewReason | null = null;
  if (matchingCustomers.length > 1) {
    groupProblem = "MULTIPLE_CUSTOMER_RECORDS";
  } else if (
    matchingCustomers.length !== 1 ||
    matchingCustomers[0].id !== input.accountCustomerId
  ) {
    groupProblem = "ACCOUNT_CUSTOMER_MISMATCH";
  } else {
    const customer = matchingCustomers[0];
    const populatedEmails = [customer.email, customer.emailNormalized]
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    if (populatedEmails.some((value) => normalizeHistoryLinkEmail(value) !== email)) {
      groupProblem = "CUSTOMER_EMAIL_MISMATCH";
    }
  }

  const toLink: CustomerIdentityRequestMatch[] = [];
  const review: CustomerHistoryLinkDecision["review"] = [];

  for (const request of input.requests) {
    // Defense in depth: the database query is normalized too, but the planner
    // independently enforces exact normalized-email equality.
    if (normalizeHistoryLinkEmail(request.requestEmail) !== email) continue;

    if (groupProblem) {
      review.push({ request, reason: groupProblem });
      continue;
    }

    if (request.customerId === input.accountCustomerId) continue;
    if (request.customerId === null) {
      toLink.push(request);
    } else {
      review.push({ request, reason: "REQUEST_ALREADY_LINKED_ELSEWHERE" });
    }
  }

  return { toLink, review };
}
