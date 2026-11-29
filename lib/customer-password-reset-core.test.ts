import assert from "node:assert/strict";
import test from "node:test";
import {
  canConsumeCustomerPasswordResetToken,
  consumeCustomerPasswordResetToken,
  type CustomerPasswordResetRecord,
  type CustomerPasswordResetTransaction,
} from "./customer-password-reset-core";

const now = new Date("2026-11-29T10:00:00.000Z");
const record: CustomerPasswordResetRecord = {
  id: "reset-token-1",
  customerAccountId: "account-1",
  expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
  consumedAt: null,
  customerAccount: {
    email: "customer@example.com",
    status: "ACTIVE",
    emailVerifiedAt: new Date("2026-11-20T10:00:00.000Z"),
    customer: { name: "Ritewheel Customer" },
  },
};

function makeTransaction(options: {
  result?: CustomerPasswordResetRecord | null;
  consumeCount?: number;
  accountUpdateCount?: number;
} = {}) {
  const calls: string[] = [];
  const tx: CustomerPasswordResetTransaction = {
    customerAuthToken: {
      findFirst: async () => options.result === undefined ? record : options.result,
      updateMany: async ({ where }) => {
        calls.push(where.id ? "consume-presented-token" : "invalidate-other-reset-tokens");
        return { count: where.id ? (options.consumeCount ?? 1) : 1 };
      },
    },
    customerAccount: {
      updateMany: async ({ data }) => {
        calls.push("update-password");
        assert.equal(data.passwordHash, "argon2id-test-hash");
        assert.equal(data.passwordChangedAt, now);
        return { count: options.accountUpdateCount ?? 1 };
      },
    },
    customerSession: {
      deleteMany: async ({ where }) => {
        calls.push("revoke-sessions");
        assert.equal(where.customerAccountId, "account-1");
        return { count: 2 };
      },
    },
  };
  return { tx, calls };
}

test("allows only live reset tokens belonging to active, verified accounts", () => {
  assert.equal(canConsumeCustomerPasswordResetToken({
    now,
    expiresAt: record.expiresAt,
    consumedAt: null,
    accountStatus: "ACTIVE",
    emailVerifiedAt: record.customerAccount.emailVerifiedAt,
  }), true);

  assert.equal(canConsumeCustomerPasswordResetToken({
    now,
    expiresAt: record.expiresAt,
    consumedAt: null,
    accountStatus: "DISABLED",
    emailVerifiedAt: record.customerAccount.emailVerifiedAt,
  }), false);

  assert.equal(canConsumeCustomerPasswordResetToken({
    now,
    expiresAt: record.expiresAt,
    consumedAt: null,
    accountStatus: "ACTIVE",
    emailVerifiedAt: null,
  }), false);

  assert.equal(canConsumeCustomerPasswordResetToken({
    now: record.expiresAt,
    expiresAt: record.expiresAt,
    consumedAt: null,
    accountStatus: "ACTIVE",
    emailVerifiedAt: record.customerAccount.emailVerifiedAt,
  }), false);

  assert.equal(canConsumeCustomerPasswordResetToken({
    now,
    expiresAt: record.expiresAt,
    consumedAt: now,
    accountStatus: "ACTIVE",
    emailVerifiedAt: record.customerAccount.emailVerifiedAt,
  }), false);
});

test("atomically changes the password, invalidates reset tokens and revokes sessions", async () => {
  const { tx, calls } = makeTransaction();
  const result = await consumeCustomerPasswordResetToken(tx, {
    tokenHash: "a".repeat(64),
    passwordHash: "argon2id-test-hash",
    now,
  });

  assert.deepEqual(result, {
    tokenRecordId: "reset-token-1",
    customerAccountId: "account-1",
    email: "customer@example.com",
    displayName: "Ritewheel Customer",
  });
  assert.deepEqual(calls, [
    "consume-presented-token",
    "update-password",
    "invalidate-other-reset-tokens",
    "revoke-sessions",
  ]);
});

test("does not mutate anything when the token is missing or already raced to consumption", async () => {
  const missing = makeTransaction({ result: null });
  assert.equal(await consumeCustomerPasswordResetToken(missing.tx, {
    tokenHash: "a".repeat(64),
    passwordHash: "argon2id-test-hash",
    now,
  }), null);
  assert.deepEqual(missing.calls, []);

  const raced = makeTransaction({ consumeCount: 0 });
  assert.equal(await consumeCustomerPasswordResetToken(raced.tx, {
    tokenHash: "a".repeat(64),
    passwordHash: "argon2id-test-hash",
    now,
  }), null);
  assert.deepEqual(raced.calls, ["consume-presented-token"]);
});

test("rolls back the transaction when the eligible account can no longer be updated", async () => {
  const { tx, calls } = makeTransaction({ accountUpdateCount: 0 });
  await assert.rejects(
    consumeCustomerPasswordResetToken(tx, {
      tokenHash: "a".repeat(64),
      passwordHash: "argon2id-test-hash",
      now,
    }),
    /could not be completed atomically/,
  );
  assert.deepEqual(calls, ["consume-presented-token", "update-password"]);
});
