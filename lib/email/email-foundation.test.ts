import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCustomerAuthUrl,
  getTransactionalEmailConfig,
  validateCanonicalAppUrl,
  validateEmailSender,
} from "./email-config";
import {
  EmailDeliveryError,
  sendEmailWithProvider,
  type EmailProvider,
  type OutboundEmail,
} from "./email-provider";
import {
  renderCustomerPasswordResetEmail,
  renderCustomerSecurityNotificationEmail,
  renderCustomerVerificationEmail,
} from "./customer-auth-templates";

const validEnv = {
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "Ritewheel Autos <no-reply@example.test>",
  APP_URL: "https://ritewheel.example.test/",
  NODE_ENV: "production",
};

test("requires all trusted transactional email configuration", () => {
  assert.throws(() => getTransactionalEmailConfig({}), /RESEND_API_KEY is required/);
  assert.throws(
    () => getTransactionalEmailConfig({ RESEND_API_KEY: "re_test" }),
    /EMAIL_FROM is required/,
  );
  assert.throws(
    () => getTransactionalEmailConfig({
      RESEND_API_KEY: "re_test",
      EMAIL_FROM: "Ritewheel <no-reply@example.test>",
    }),
    /APP_URL is required/,
  );
  assert.deepEqual(getTransactionalEmailConfig(validEnv), {
    apiKey: "re_test_key",
    from: "Ritewheel Autos <no-reply@example.test>",
    appUrl: "https://ritewheel.example.test",
  });
});

test("validates sender addresses and blocks header injection", () => {
  assert.equal(validateEmailSender("no-reply@example.test"), "no-reply@example.test");
  assert.equal(
    validateEmailSender("Ritewheel Autos <no-reply@example.test>"),
    "Ritewheel Autos <no-reply@example.test>",
  );
  assert.throws(() => validateEmailSender("Ritewheel\r\nBcc: attacker@example.test <no-reply@example.test>"));
  assert.throws(() => validateEmailSender("not-an-email"));
});

test("requires HTTPS canonical URLs in production and only permits local HTTP in development", () => {
  assert.equal(
    validateCanonicalAppUrl("http://localhost:3000/", "development"),
    "http://localhost:3000",
  );
  assert.throws(() => validateCanonicalAppUrl("http://localhost:3000", "production"));
  assert.throws(() => validateCanonicalAppUrl("https://example.test/untrusted/path", "production"));
  assert.throws(() => validateCanonicalAppUrl("https://user:pass@example.test", "production"));
  assert.throws(() => validateCanonicalAppUrl("https://example.test/?next=//evil.test", "production"));
  assert.throws(() => renderCustomerVerificationEmail({
    verificationUrl: "javascript:alert(1)",
  }));
});

test("builds verification and reset links from the configured origin only", () => {
  const token = "A".repeat(43);
  assert.equal(
    buildCustomerAuthUrl("verification", token, "https://ritewheel.example.test"),
    `https://ritewheel.example.test/account/verify-email?token=${token}`,
  );
  assert.equal(
    buildCustomerAuthUrl("password-reset", token, "https://ritewheel.example.test"),
    `https://ritewheel.example.test/account/reset-password?token=${token}`,
  );
  assert.throws(() => buildCustomerAuthUrl("verification", "short", "https://ritewheel.example.test"));
  assert.equal(
    buildCustomerAuthUrl(
      "verification",
      token,
      "http://localhost:3000",
      "development",
    ),
    `http://localhost:3000/account/verify-email?token=${token}`,
  );
});

test("renders verification and password-reset emails with escaped names and the agreed expiry", () => {
  const verification = renderCustomerVerificationEmail({
    displayName: "<img src=x onerror=alert(1)>",
    verificationUrl: "https://ritewheel.example.test/account/verify-email?token=abc",
  });
  assert.equal(verification.subject, "Verify your Ritewheel Autos email");
  assert.match(verification.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(verification.html, /<img src=x/);
  assert.match(verification.text, /expires in 24 hours/);

  const multilineName = renderCustomerVerificationEmail({
    displayName: "Customer\\nSecurity update",
    verificationUrl: "https://ritewheel.example.test/account/verify-email?token=abc",
  });
  assert.doesNotMatch(multilineName.text, /\\nSecurity update/);
  assert.match(multilineName.text, /Hello Customer Security update,/);

  const reset = renderCustomerPasswordResetEmail({
    resetUrl: "https://ritewheel.example.test/account/reset-password?token=abc",
  });
  assert.equal(reset.subject, "Reset your Ritewheel Autos password");
  assert.match(reset.text, /expires in 30 minutes/);
});

test("renders security notifications without exposing tokens or credentials", () => {
  const message = renderCustomerSecurityNotificationEmail({
    displayName: "A customer",
    event: "PASSWORD_CHANGED",
    occurredAt: new Date("2026-11-29T08:00:00.000Z"),
  });
  assert.match(message.subject, /password was changed/);
  assert.match(message.text, /2026-11-29T08:00:00.000Z/);
  assert.doesNotMatch(message.html, /token|passwordHash|secret/i);
});

test("provider injection sends the expected event and preserves idempotency", async () => {
  const sentMessages: OutboundEmail[] = [];
  const provider: EmailProvider = {
    async send(message) {
      sentMessages.push(message);
      return { id: "email_test_123" };
    },
  };

  const result = await sendEmailWithProvider(
    provider,
    "Ritewheel Autos <no-reply@example.test>",
    {
      to: "customer@example.test",
      idempotencyKey: "customer-auth/verification/cuid123",
      subject: "Verify your email",
      html: "<p>Verify</p>",
      text: "Verify",
    },
  );

  assert.deepEqual(result, { id: "email_test_123" });
  assert.equal(sentMessages[0]?.from, "Ritewheel Autos <no-reply@example.test>");
  assert.equal(sentMessages[0]?.idempotencyKey, "customer-auth/verification/cuid123");
  assert.equal(sentMessages[0]?.to, "customer@example.test");
});

test("rejects invalid outbound input and hides provider error details behind a safe error", async () => {
  const provider: EmailProvider = {
    async send() {
      throw new Error("Sensitive provider response containing a token");
    },
  };

  await assert.rejects(
    sendEmailWithProvider(provider, "sender@example.test", {
      to: "bad-address",
      idempotencyKey: "event/1",
      subject: "Subject",
      html: "<p>Body</p>",
      text: "Body",
    }),
    /valid recipient/,
  );

  await assert.rejects(
    sendEmailWithProvider(provider, "sender@example.test", {
      to: "customer@example.test",
      idempotencyKey: "event/1",
      subject: "Subject",
      html: "<p>Body</p>",
      text: "Body",
    }),
    (error: unknown) => {
      assert.ok(error instanceof EmailDeliveryError);
      assert.equal(error.message, "Transactional email delivery failed.");
      return true;
    },
  );
});

test("validates sender configuration at the provider boundary", async () => {
  const provider: EmailProvider = {
    async send() {
      return { id: "email_test_456" };
    },
  };

  await assert.rejects(
    sendEmailWithProvider(provider, "Bad Sender\\r\\nBcc: attacker@example.test", {
      to: "customer@example.test",
      idempotencyKey: "event/2",
      subject: "Subject",
      html: "<p>Body</p>",
      text: "Body",
    }),
    /EMAIL_FROM must be a valid sender address/,
  );
});
