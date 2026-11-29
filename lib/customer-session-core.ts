export const CUSTOMER_SESSION_IDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const CUSTOMER_SESSION_ABSOLUTE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CUSTOMER_SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

const CUSTOMER_SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function getCustomerSessionAbsoluteExpiry(now: Date): Date {
  assertValidDate(now, "now");
  return new Date(now.getTime() + CUSTOMER_SESSION_ABSOLUTE_TTL_MS);
}

export function getCustomerSessionIdleExpiry(
  now: Date,
  absoluteExpiresAt: Date,
): Date {
  assertValidDate(now, "now");
  assertValidDate(absoluteExpiresAt, "absoluteExpiresAt");

  return new Date(
    Math.min(
      now.getTime() + CUSTOMER_SESSION_IDLE_TTL_MS,
      absoluteExpiresAt.getTime(),
    ),
  );
}

export function isCustomerSessionLive(input: {
  now: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}): boolean {
  assertValidDate(input.now, "now");
  assertValidDate(input.idleExpiresAt, "idleExpiresAt");
  assertValidDate(input.absoluteExpiresAt, "absoluteExpiresAt");

  return (
    input.now.getTime() < input.idleExpiresAt.getTime() &&
    input.now.getTime() < input.absoluteExpiresAt.getTime()
  );
}

export function shouldRefreshCustomerSession(
  lastSeenAt: Date,
  now: Date,
): boolean {
  assertValidDate(lastSeenAt, "lastSeenAt");
  assertValidDate(now, "now");

  return (
    now.getTime() - lastSeenAt.getTime() >=
    CUSTOMER_SESSION_TOUCH_INTERVAL_MS
  );
}

export function isCustomerSessionTokenWellFormed(token: string): boolean {
  return CUSTOMER_SESSION_TOKEN_PATTERN.test(token);
}

function assertValidDate(value: Date, name: string): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    throw new TypeError(`Customer session ${name} must be a valid Date.`);
  }
}
