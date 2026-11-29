import assert from "node:assert/strict";
import test from "node:test";
import { changeCustomerPasswordAtomically } from "./customer-password-change-core";

test("password change updates credentials and revokes sessions and reset tokens", async () => {
  const calls: string[] = [];
  const tx = {
    customerAccount: { updateMany: async () => { calls.push("account"); return { count: 1 }; } },
    customerSession: { deleteMany: async () => { calls.push("sessions"); return { count: 3 }; } },
    customerAuthToken: { updateMany: async () => { calls.push("tokens"); return { count: 2 }; } },
  };
  assert.equal(await changeCustomerPasswordAtomically(tx, { customerAccountId: "account-1", passwordHash: "hash", now: new Date() }), true);
  assert.deepEqual(calls, ["account", "sessions", "tokens"]);
});

test("does not revoke anything if the account update is not eligible", async () => {
  const calls: string[] = [];
  const tx = {
    customerAccount: { updateMany: async () => { calls.push("account"); return { count: 0 }; } },
    customerSession: { deleteMany: async () => { calls.push("sessions"); return { count: 0 }; } },
    customerAuthToken: { updateMany: async () => { calls.push("tokens"); return { count: 0 }; } },
  };
  assert.equal(await changeCustomerPasswordAtomically(tx, { customerAccountId: "account-1", passwordHash: "hash", now: new Date() }), false);
  assert.deepEqual(calls, ["account"]);
});
