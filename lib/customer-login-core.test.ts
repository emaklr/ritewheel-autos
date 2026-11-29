import assert from "node:assert/strict";
import test from "node:test";
import { canCreateCustomerLoginSession } from "./customer-login-core";

const verifiedAt = new Date("2026-11-29T10:00:00.000Z");

test("allows a session only for an active account with a correct password and verified email", () => {
  assert.equal(
    canCreateCustomerLoginSession({
      passwordMatches: true,
      status: "ACTIVE",
      emailVerifiedAt: verifiedAt,
    }),
    true,
  );
});

test("rejects wrong passwords, disabled accounts and unverified accounts", () => {
  assert.equal(
    canCreateCustomerLoginSession({
      passwordMatches: false,
      status: "ACTIVE",
      emailVerifiedAt: verifiedAt,
    }),
    false,
  );
  assert.equal(
    canCreateCustomerLoginSession({
      passwordMatches: true,
      status: "DISABLED",
      emailVerifiedAt: verifiedAt,
    }),
    false,
  );
  assert.equal(
    canCreateCustomerLoginSession({
      passwordMatches: true,
      status: "ACTIVE",
      emailVerifiedAt: null,
    }),
    false,
  );
});
