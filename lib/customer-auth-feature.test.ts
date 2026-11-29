import assert from "node:assert/strict";
import test from "node:test";
import { isCustomerAuthFeatureReady } from "./customer-auth-feature-core";

const readyEnvironment = {
  CUSTOMER_AUTH_ENABLED: "true",
  CUSTOMER_AUTH_RETENTION_POLICY_APPROVED: "true",
  CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED: "true",
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "Ritewheel Autos <accounts@ritewheelautos.com>",
  APP_URL: "https://ritewheel-autos.vercel.app",
  NODE_ENV: "production",
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "test-token",
};

test("customer auth stays disabled unless the explicit rollout flag is enabled", () => {
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, CUSTOMER_AUTH_ENABLED: undefined }), false);
});

test("customer auth requires explicit retention-policy and verified-sender approvals", () => {
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, CUSTOMER_AUTH_RETENTION_POLICY_APPROVED: undefined }), false);
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED: undefined }), false);
});

test("customer auth requires Upstash credentials and valid transactional email settings", () => {
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, UPSTASH_REDIS_REST_TOKEN: undefined }), false);
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, RESEND_API_KEY: undefined }), false);
  assert.equal(isCustomerAuthFeatureReady({ ...readyEnvironment, APP_URL: "http://ritewheel-autos.vercel.app" }), false);
});

test("customer auth is ready only when every explicit gate and configuration is present", () => {
  assert.equal(isCustomerAuthFeatureReady(readyEnvironment), true);
});
