import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOMER_PASSWORD_MAX_BYTES,
  CUSTOMER_PASSWORD_MIN_BYTES,
  hashCustomerPassword,
  verifyCustomerPassword,
} from "./customer-password";

test("hashes with Argon2id, unique salts, and verifies the original password", async () => {
  const password = "correct horse battery";
  const firstHash = await hashCustomerPassword(password);
  const secondHash = await hashCustomerPassword(password);

  assert.match(
    firstHash,
    /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
  );
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyCustomerPassword(password, firstHash), true);
  assert.equal(await verifyCustomerPassword("incorrect password", firstHash), false);
});

test("enforces password limits using UTF-8 bytes without trimming the password", async () => {
  assert.equal(CUSTOMER_PASSWORD_MIN_BYTES, 12);
  assert.equal(CUSTOMER_PASSWORD_MAX_BYTES, 128);
  await assert.rejects(hashCustomerPassword("short"), /12–128 UTF-8 bytes/);
  await assert.rejects(hashCustomerPassword("   "), /cannot be blank/);
  await assert.rejects(hashCustomerPassword("a".repeat(129)), /12–128 UTF-8 bytes/);

  const multibytePassword = "é".repeat(6);
  assert.equal(Buffer.byteLength(multibytePassword, "utf8"), 12);
  const hash = await hashCustomerPassword(multibytePassword);
  assert.equal(await verifyCustomerPassword(multibytePassword, hash), true);
});

test("fails closed for malformed, unsupported, or oversized verification inputs", async () => {
  assert.equal(await verifyCustomerPassword("any password", "not-a-hash"), false);
  assert.equal(
    await verifyCustomerPassword(
      "any password",
      "$argon2i$v=19$m=19456,t=2,p=1$YWJjZGVmZ2hpamtsbW5vcA$YWJjZGVmZ2hpamtsbW5vcHFyc3R1dnd4eXowMTIzNDU",
    ),
    false,
  );
  assert.equal(
    await verifyCustomerPassword("x".repeat(129), "not-a-hash"),
    false,
  );
});
