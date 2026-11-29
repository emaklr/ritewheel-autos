import "server-only";

import * as argon2 from "argon2";

export const CUSTOMER_PASSWORD_MIN_BYTES = 12;
export const CUSTOMER_PASSWORD_MAX_BYTES = 128;

const ARGON2ID_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  saltLength: 16,
  hashLength: 32,
} as const;

// Accept only the parameter set this service currently issues. When policy is
// upgraded, add the new reviewed PHC parameter set explicitly before rollout.
const CUSTOMER_PASSWORD_HASH_PATTERN =
  /^\$argon2id\$v=19\$m=19456,t=2,p=1\$([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/;

function hasValidPasswordLength(password: string): boolean {
  const bytes = Buffer.byteLength(password, "utf8");
  return (
    password.trim().length > 0 &&
    bytes >= CUSTOMER_PASSWORD_MIN_BYTES &&
    bytes <= CUSTOMER_PASSWORD_MAX_BYTES
  );
}

function isSupportedCustomerPasswordHash(
  storedHash: string,
): boolean {
  const match = CUSTOMER_PASSWORD_HASH_PATTERN.exec(storedHash);
  if (!match) return false;

  return (
    Buffer.from(match[1], "base64").length === ARGON2ID_OPTIONS.saltLength &&
    Buffer.from(match[2], "base64").length === ARGON2ID_OPTIONS.hashLength
  );
}

/**
 * Hashes a customer password with Argon2id. Passwords are measured in UTF-8
 * bytes, are never trimmed or normalized, and must be 12–128 bytes long.
 * The returned PHC string contains the algorithm parameters and random salt.
 */
export async function hashCustomerPassword(password: string): Promise<string> {
  if (typeof password !== "string" || !hasValidPasswordLength(password)) {
    throw new TypeError(
      `Customer passwords must contain ${CUSTOMER_PASSWORD_MIN_BYTES}–${CUSTOMER_PASSWORD_MAX_BYTES} UTF-8 bytes and cannot be blank.`,
    );
  }

  return argon2.hash(password, ARGON2ID_OPTIONS);
}

/**
 * Verifies a password against a hash issued by this service. Malformed or
 * unsupported stored hashes fail closed; native/runtime errors are allowed
 * to propagate so operational failures are not mistaken for bad credentials.
 */
export async function verifyCustomerPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > CUSTOMER_PASSWORD_MAX_BYTES ||
    !isSupportedCustomerPasswordHash(storedHash)
  ) {
    return false;
  }

  return argon2.verify(storedHash, password);
}
