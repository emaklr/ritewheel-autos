import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CUSTOMER_SESSION_ABSOLUTE_TTL_MS,
  CUSTOMER_SESSION_IDLE_TTL_MS,
  CUSTOMER_SESSION_TOUCH_INTERVAL_MS,
  getCustomerSessionAbsoluteExpiry,
  getCustomerSessionIdleExpiry,
  isCustomerSessionLive,
  isCustomerSessionTokenWellFormed,
  shouldRefreshCustomerSession,
} from "./customer-session-core";

const start = new Date("2026-01-01T00:00:00.000Z");

test("customer sessions use a seven-day idle window", () => {
  const absoluteExpiry = getCustomerSessionAbsoluteExpiry(start);
  const idleExpiry = getCustomerSessionIdleExpiry(start, absoluteExpiry);

  assert.equal(CUSTOMER_SESSION_IDLE_TTL_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(idleExpiry.getTime(), start.getTime() + CUSTOMER_SESSION_IDLE_TTL_MS);
});

test("customer sessions have a fixed thirty-day absolute expiry", () => {
  const absoluteExpiry = getCustomerSessionAbsoluteExpiry(start);

  assert.equal(CUSTOMER_SESSION_ABSOLUTE_TTL_MS, 30 * 24 * 60 * 60 * 1000);
  assert.equal(
    absoluteExpiry.getTime(),
    start.getTime() + CUSTOMER_SESSION_ABSOLUTE_TTL_MS,
  );
});

test("idle refresh never extends beyond the absolute expiry", () => {
  const absoluteExpiry = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const now = new Date(start.getTime() + 90 * 60 * 1000);

  assert.equal(
    getCustomerSessionIdleExpiry(now, absoluteExpiry).getTime(),
    absoluteExpiry.getTime(),
  );
});

test("session validity requires both idle and absolute expiries to be in the future", () => {
  const now = new Date(start.getTime() + 1_000);
  const idleExpiresAt = new Date(start.getTime() + 2_000);
  const absoluteExpiresAt = new Date(start.getTime() + 3_000);

  assert.equal(
    isCustomerSessionLive({ now, idleExpiresAt, absoluteExpiresAt }),
    true,
  );
  assert.equal(
    isCustomerSessionLive({
      now: idleExpiresAt,
      idleExpiresAt,
      absoluteExpiresAt,
    }),
    false,
  );
  assert.equal(
    isCustomerSessionLive({
      now: absoluteExpiresAt,
      idleExpiresAt: new Date(absoluteExpiresAt.getTime() + 1_000),
      absoluteExpiresAt,
    }),
    false,
  );
});

test("session activity refresh is throttled to five-minute intervals", () => {
  const beforeInterval = new Date(
    start.getTime() + CUSTOMER_SESSION_TOUCH_INTERVAL_MS - 1,
  );
  const atInterval = new Date(
    start.getTime() + CUSTOMER_SESSION_TOUCH_INTERVAL_MS,
  );

  assert.equal(shouldRefreshCustomerSession(start, beforeInterval), false);
  assert.equal(shouldRefreshCustomerSession(start, atInterval), true);
  assert.equal(shouldRefreshCustomerSession(atInterval, start), false);
});

test("customer session cookies accept only a 32-byte base64url token shape", () => {
  assert.equal(isCustomerSessionTokenWellFormed("A".repeat(43)), true);
  assert.equal(isCustomerSessionTokenWellFormed("A".repeat(42)), false);
  assert.equal(isCustomerSessionTokenWellFormed("A".repeat(44)), false);
  assert.equal(isCustomerSessionTokenWellFormed("A".repeat(42) + "!"), false);
});
