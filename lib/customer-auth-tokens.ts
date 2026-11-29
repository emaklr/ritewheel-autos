import "server-only";

import { getPrismaClient } from "@/lib/db";
import { linkVerifiedCustomerHistory } from "@/lib/customer-history-link";
import {
  createCustomerAuthToken,
  getCustomerAuthTokenExpiry,
  hashCustomerAuthToken,
  isCustomerAuthTokenWellFormed,
  type CustomerAuthTokenPurpose,
} from "@/lib/customer-auth-token-core";

export interface IssuedCustomerAuthToken {
  /** Raw token is returned once so the caller can construct the email. */
  token: string;
  tokenRecordId: string;
  expiresAt: Date;
}

/**
 * Issues a purpose-bound token and invalidates any older unconsumed token of
 * the same purpose in one transaction. The raw token is never persisted.
 */
export async function issueCustomerAuthToken(
  customerAccountId: string,
  purpose: CustomerAuthTokenPurpose,
  now: Date = new Date(),
): Promise<IssuedCustomerAuthToken> {
  if (!customerAccountId.trim()) {
    throw new TypeError("A customer account ID is required.");
  }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new TypeError("A valid token creation date is required.");
  }

  const token = createCustomerAuthToken();
  const tokenHash = hashCustomerAuthToken(token);
  const expiresAt = getCustomerAuthTokenExpiry(purpose, now);
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const account = await tx.customerAccount.findFirst({
      where: {
        id: customerAccountId,
        status: "ACTIVE",
        ...(purpose === "EMAIL_VERIFICATION"
          ? { emailVerifiedAt: null }
          : { emailVerifiedAt: { not: null } }),
      },
      select: { id: true },
    });

    if (!account) {
      throw new Error("The customer account is not eligible for this authentication token.");
    }

    await tx.customerAuthToken.updateMany({
      where: {
        customerAccountId: account.id,
        purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    const record = await tx.customerAuthToken.create({
      data: {
        customerAccountId: account.id,
        tokenHash,
        purpose,
        expiresAt,
        createdAt: now,
      },
      select: { id: true },
    });

    return {
      token,
      tokenRecordId: record.id,
      expiresAt,
    };
  }, { isolationLevel: "Serializable" });
}

/**
 * Atomically consumes a live verification token and marks the active account
 * verified. Replays, expired tokens, disabled accounts and wrong-purpose
 * tokens return false. The token and account update commit or roll back
 * together, including when two requests race to consume the same token.
 */
export async function verifyCustomerEmailToken(
  token: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isCustomerAuthTokenWellFormed(token)) return false;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new TypeError("A valid verification date is required.");
  }

  const tokenHash = hashCustomerAuthToken(token);
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const record = await tx.customerAuthToken.findFirst({
      where: {
        tokenHash,
        purpose: "EMAIL_VERIFICATION",
        consumedAt: null,
        expiresAt: { gt: now },
        customerAccount: {
          status: "ACTIVE",
          emailVerifiedAt: null,
        },
      },
      select: {
        id: true,
        customerAccountId: true,
        customerAccount: {
          select: { id: true, customerId: true, email: true },
        },
      },
    });

    if (!record) return false;

    const consumed = await tx.customerAuthToken.updateMany({
      where: {
        id: record.id,
        tokenHash,
        purpose: "EMAIL_VERIFICATION",
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if (consumed.count !== 1) return false;

    const verified = await tx.customerAccount.updateMany({
      where: {
        id: record.customerAccountId,
        status: "ACTIVE",
        emailVerifiedAt: null,
      },
      data: { emailVerifiedAt: now },
    });

    if (verified.count !== 1) {
      // Throwing rolls the token consumption back with the transaction.
      throw new Error("Customer verification could not be completed atomically.");
    }

    await linkVerifiedCustomerHistory(tx, {
      customerAccountId: record.customerAccount.id,
      accountCustomerId: record.customerAccount.customerId,
      verifiedEmail: record.customerAccount.email,
    });

    return true;
  }, { isolationLevel: "Serializable" });
}
