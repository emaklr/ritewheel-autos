import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/db";
import {
  CUSTOMER_SESSION_ABSOLUTE_TTL_MS,
  CUSTOMER_SESSION_TOUCH_INTERVAL_MS,
  getCustomerSessionAbsoluteExpiry,
  getCustomerSessionIdleExpiry,
  isCustomerSessionTokenWellFormed,
  shouldRefreshCustomerSession,
} from "@/lib/customer-session-core";

const CUSTOMER_COOKIE = "ritewheel_customer_session";
const CUSTOMER_COOKIE_MAX_AGE_SECONDS =
  CUSTOMER_SESSION_ABSOLUTE_TTL_MS / 1000;

function hashCustomerSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a database-backed session for an active, email-verified account.
 * The raw opaque token is returned once for the HttpOnly cookie; only its
 * SHA-256 hash is persisted.
 */
export async function createCustomerSession(
  customerAccountId: string,
): Promise<string> {
  if (!customerAccountId.trim()) {
    throw new TypeError("A customer account ID is required.");
  }

  const prisma = getPrismaClient();
  const account = await prisma.customerAccount.findFirst({
    where: {
      id: customerAccountId,
      status: "ACTIVE",
      emailVerifiedAt: { not: null },
    },
    select: { id: true },
  });

  if (!account) {
    throw new Error("The customer account is not eligible for a session.");
  }

  const now = new Date();
  const absoluteExpiresAt = getCustomerSessionAbsoluteExpiry(now);
  const token = randomBytes(32).toString("base64url");

  await prisma.customerSession.create({
    data: {
      customerAccountId: account.id,
      tokenHash: hashCustomerSessionToken(token),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: getCustomerSessionIdleExpiry(now, absoluteExpiresAt),
      absoluteExpiresAt,
    },
  });

  return token;
}

/** Sets a dedicated HttpOnly cookie; it is never readable by client JS. */
export function setCustomerSessionCookie(
  response: NextResponse,
  token: string,
): void {
  if (!isCustomerSessionTokenWellFormed(token)) {
    throw new TypeError("Invalid customer session token.");
  }

  response.cookies.set({
    name: CUSTOMER_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: CUSTOMER_COOKIE_MAX_AGE_SECONDS,
  });
}

/**
 * Revokes the current database session and clears the browser cookie.
 * If the database cannot revoke the session, the caller receives the error.
 */
export async function clearCustomerSessionCookie(
  response: NextResponse,
): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE)?.value;

  response.cookies.set({
    name: CUSTOMER_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  if (token && isCustomerSessionTokenWellFormed(token)) {
    await getPrismaClient().customerSession.deleteMany({
      where: { tokenHash: hashCustomerSessionToken(token) },
    });
  }
}

/**
 * Resolves only active, verified customers. Both database expiry deadlines
 * are authoritative; cookie expiry alone never grants access. lastSeenAt is
 * refreshed at most once per five minutes to avoid a write on every request.
 */
export async function getCurrentCustomer() {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE)?.value;

  if (!token || !isCustomerSessionTokenWellFormed(token)) return null;

  const prisma = getPrismaClient();
  const now = new Date();
  const session = await prisma.customerSession.findFirst({
    where: {
      tokenHash: hashCustomerSessionToken(token),
      expiresAt: { gt: now },
      absoluteExpiresAt: { gt: now },
      customerAccount: {
        status: "ACTIVE",
        emailVerifiedAt: { not: null },
      },
    },
    select: {
      id: true,
      lastSeenAt: true,
      absoluteExpiresAt: true,
      customerAccount: {
        select: {
          id: true,
          email: true,
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
        },
      },
    },
  });

  if (!session) return null;

  if (shouldRefreshCustomerSession(session.lastSeenAt, now)) {
    const staleBefore = new Date(
      now.getTime() - CUSTOMER_SESSION_TOUCH_INTERVAL_MS,
    );

    await prisma.customerSession.updateMany({
      where: {
        id: session.id,
        lastSeenAt: { lte: staleBefore },
        expiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      data: {
        lastSeenAt: now,
        expiresAt: getCustomerSessionIdleExpiry(
          now,
          session.absoluteExpiresAt,
        ),
      },
    });
  }

  return session.customerAccount;
}

/** Revokes every active or expired browser session for an account. */
export async function revokeAllCustomerSessions(
  customerAccountId: string,
): Promise<number> {
  if (!customerAccountId.trim()) {
    throw new TypeError("A customer account ID is required.");
  }

  const result = await getPrismaClient().customerSession.deleteMany({
    where: { customerAccountId },
  });

  return result.count;
}
