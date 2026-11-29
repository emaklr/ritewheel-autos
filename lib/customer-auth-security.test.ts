import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOMER_AUTH_TOKEN_BYTES,
  CUSTOMER_EMAIL_VERIFICATION_TTL_MS,
  CUSTOMER_PASSWORD_RESET_TTL_MS,
  createCustomerAuthToken,
  getCustomerAuthTokenExpiry,
  hashCustomerAuthToken,
  isCustomerAuthTokenLive,
  isCustomerAuthTokenWellFormed,
  normalizeCustomerEmail,
} from "./customer-auth-token-core";
import { checkCustomerAuthMutationOrigin } from "./customer-auth-origin-core";

test("normalizes customer emails without provider-specific rewriting", () => {
  assert.equal(normalizeCustomerEmail("  SeUn.Example+car@GMAIL.com  "), "seun.example+car@gmail.com");
});

test("creates high-entropy URL-safe tokens and stores only a stable SHA-256 digest", () => {
  const first = createCustomerAuthToken();
  const second = createCustomerAuthToken();

  assert.equal(CUSTOMER_AUTH_TOKEN_BYTES, 32);
  assert.equal(Buffer.from(first, "base64url").length, 32);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(isCustomerAuthTokenWellFormed(first), true);
  assert.notEqual(first, second);

  const digest = hashCustomerAuthToken(first);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(hashCustomerAuthToken(first), digest);
  assert.throws(() => hashCustomerAuthToken("short"), /Invalid customer authentication token/);
  assert.equal(isCustomerAuthTokenWellFormed("a".repeat(43)), true);
  assert.equal(isCustomerAuthTokenWellFormed("a".repeat(42)), false);
});

test("applies the agreed 24-hour verification and 30-minute reset lifetimes", () => {
  const now = new Date("2026-11-29T10:00:00.000Z");

  assert.equal(
    getCustomerAuthTokenExpiry("EMAIL_VERIFICATION", now).getTime(),
    now.getTime() + CUSTOMER_EMAIL_VERIFICATION_TTL_MS,
  );
  assert.equal(
    getCustomerAuthTokenExpiry("PASSWORD_RESET", now).getTime(),
    now.getTime() + CUSTOMER_PASSWORD_RESET_TTL_MS,
  );
  assert.equal(CUSTOMER_EMAIL_VERIFICATION_TTL_MS, 24 * 60 * 60 * 1000);
  assert.equal(CUSTOMER_PASSWORD_RESET_TTL_MS, 30 * 60 * 1000);
});

test("requires unconsumed tokens to be strictly before their expiry", () => {
  const now = new Date("2026-11-29T10:00:00.000Z");
  const expiresAt = new Date(now.getTime() + 1_000);

  assert.equal(isCustomerAuthTokenLive({ now, expiresAt, consumedAt: null }), true);
  assert.equal(
    isCustomerAuthTokenLive({ now: expiresAt, expiresAt, consumedAt: null }),
    false,
  );
  assert.equal(
    isCustomerAuthTokenLive({
      now,
      expiresAt,
      consumedAt: new Date("2026-11-29T09:59:59.000Z"),
    }),
    false,
  );
});

test("allows only an exact configured origin for customer mutation requests", () => {
  const appUrl = "https://ritewheel-autos.vercel.app";

  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      origin: appUrl,
      secFetchSite: "same-origin",
      appUrl,
      nodeEnv: "production",
    }),
    { allowed: true },
  );

  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      origin: appUrl,
      appUrl,
      nodeEnv: "production",
    }),
    { allowed: true },
  );
});

test("rejects missing, null, cross-origin, sibling-site, and malformed origins", () => {
  const appUrl = "https://ritewheel-autos.vercel.app";
  const base = { appUrl, nodeEnv: "production" };

  assert.deepEqual(
    checkCustomerAuthMutationOrigin({ ...base, origin: null }),
    { allowed: false, reason: "missing_origin" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({ ...base, origin: "null" }),
    { allowed: false, reason: "missing_origin" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      ...base,
      origin: "https://attacker.example",
      secFetchSite: "cross-site",
    }),
    { allowed: false, reason: "fetch_site_mismatch" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      ...base,
      origin: "https://preview.ritewheel-autos.vercel.app",
      secFetchSite: "same-site",
    }),
    { allowed: false, reason: "fetch_site_mismatch" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      ...base,
      origin: "https://attacker.example",
    }),
    { allowed: false, reason: "origin_mismatch" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      ...base,
      origin: "https://ritewheel-autos.vercel.app/path",
    }),
    { allowed: false, reason: "invalid_origin" },
  );
});

test("fails closed for missing or non-canonical APP_URL", () => {
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      origin: "https://ritewheel-autos.vercel.app",
      appUrl: "",
      nodeEnv: "production",
    }),
    { allowed: false, reason: "invalid_app_url" },
  );
  assert.deepEqual(
    checkCustomerAuthMutationOrigin({
      origin: "http://ritewheel-autos.vercel.app",
      appUrl: "http://ritewheel-autos.vercel.app",
      nodeEnv: "production",
    }),
    { allowed: false, reason: "invalid_app_url" },
  );
});
