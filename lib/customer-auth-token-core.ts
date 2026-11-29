import { createHash, randomBytes } from "node:crypto";

export type CustomerAuthTokenPurpose =
  | "EMAIL_VERIFICATION"
  | "PASSWORD_RESET";

export const CUSTOMER_AUTH_TOKEN_BYTES = 32;
export const CUSTOMER_EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const CUSTOMER_PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

const CUSTOMER_AUTH_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Email identity normalization is deliberately provider-agnostic. */
export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Returns one high-entropy token suitable for a single-use email link. */
export function createCustomerAuthToken(): string {
  return randomBytes(CUSTOMER_AUTH_TOKEN_BYTES).toString("base64url");
}

/** Persist only this digest. Never store or log the raw token. */
export function hashCustomerAuthToken(token: string): string {
  if (!isCustomerAuthTokenWellFormed(token)) {
    throw new TypeError("Invalid customer authentication token.");
  }

  return createHash("sha256").update(token).digest("hex");
}

export function isCustomerAuthTokenWellFormed(token: string): boolean {
  return CUSTOMER_AUTH_TOKEN_PATTERN.test(token);
}

export function getCustomerAuthTokenExpiry(
  purpose: CustomerAuthTokenPurpose,
  createdAt: Date,
): Date {
  assertValidDate(createdAt);

  const ttl =
    purpose === "EMAIL_VERIFICATION"
      ? CUSTOMER_EMAIL_VERIFICATION_TTL_MS
      : CUSTOMER_PASSWORD_RESET_TTL_MS;

  return new Date(createdAt.getTime() + ttl);
}

export function isCustomerAuthTokenLive(input: {
  now: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}): boolean {
  assertValidDate(input.now);
  assertValidDate(input.expiresAt);

  if (input.consumedAt !== null) assertValidDate(input.consumedAt);

  return input.consumedAt === null && input.now.getTime() < input.expiresAt.getTime();
}

function assertValidDate(value: Date): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    throw new TypeError("Customer authentication token dates must be valid Date values.");
  }
}
