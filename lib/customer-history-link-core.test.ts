import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeHistoryLinkEmail,
  planCustomerHistoryLinking,
  type CustomerIdentityCustomerMatch,
  type CustomerIdentityRequestMatch,
} from "./customer-history-link-core";

const customer: CustomerIdentityCustomerMatch = {
  id: "customer-1",
  email: "seun@example.com",
  emailNormalized: "seun@example.com",
};

function request(overrides: Partial<CustomerIdentityRequestMatch> = {}): CustomerIdentityRequestMatch {
  return {
    requestType: "ENQUIRY",
    id: "request-1",
    customerId: null,
    requestEmail: "SEUN@example.com ",
    ...overrides,
  };
}

test("normalizes email by trimming and lowercasing only", () => {
  assert.equal(normalizeHistoryLinkEmail(" SeUn+car@Example.com "), "seun+car@example.com");
  assert.equal(normalizeHistoryLinkEmail(""), null);
  assert.equal(normalizeHistoryLinkEmail(null), null);
});

test("links exact-email guest requests only to the account's unique matching Customer", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: " seun@example.com ",
    accountCustomerId: "customer-1",
    customers: [customer],
    requests: [
      request(),
      request({ id: "request-2", requestType: "TEST_DRIVE" }),
      request({ id: "request-3", requestType: "SOURCING_REQUEST", customerId: "customer-1" }),
      request({ id: "request-4", requestEmail: "other@example.com" }),
    ],
  });

  assert.deepEqual(result.toLink.map((item) => item.id), ["request-1", "request-2"]);
  assert.deepEqual(result.review, []);
});

test("flags all matching requests when multiple CRM Customers share the verified email", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: "seun@example.com",
    accountCustomerId: "customer-1",
    customers: [customer, { ...customer, id: "customer-duplicate" }],
    requests: [request(), request({ id: "request-2", customerId: "customer-1" })],
  });

  assert.deepEqual(result.toLink, []);
  assert.deepEqual(result.review.map((item) => item.reason), [
    "MULTIPLE_CUSTOMER_RECORDS",
    "MULTIPLE_CUSTOMER_RECORDS",
  ]);
});

test("does not link when the account's Customer does not uniquely match the email", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: "seun@example.com",
    accountCustomerId: "different-customer",
    customers: [customer],
    requests: [request()],
  });

  assert.equal(result.toLink.length, 0);
  assert.equal(result.review[0]?.reason, "ACCOUNT_CUSTOMER_MISMATCH");
});

test("flags conflicting raw and normalized Customer email values", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: "seun@example.com",
    accountCustomerId: "customer-1",
    customers: [{ ...customer, email: "other@example.com" }],
    requests: [request()],
  });

  assert.equal(result.toLink.length, 0);
  assert.equal(result.review[0]?.reason, "CUSTOMER_EMAIL_MISMATCH");
});

test("never overwrites a request already linked to another Customer", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: "seun@example.com",
    accountCustomerId: "customer-1",
    customers: [customer],
    requests: [request({ customerId: "customer-2" })],
  });

  assert.deepEqual(result.toLink, []);
  assert.equal(result.review[0]?.reason, "REQUEST_ALREADY_LINKED_ELSEWHERE");
});

test("uses no name or phone similarity when selecting a Customer", () => {
  const result = planCustomerHistoryLinking({
    verifiedEmail: "seun@example.com",
    accountCustomerId: "customer-1",
    customers: [{ ...customer, email: "another@example.com", emailNormalized: "another@example.com" }],
    requests: [request()],
  });

  assert.equal(result.toLink.length, 0);
  assert.equal(result.review[0]?.reason, "ACCOUNT_CUSTOMER_MISMATCH");
});
