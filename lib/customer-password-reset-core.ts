import { isCustomerAuthTokenLive } from "./customer-auth-token-core";

export interface CustomerPasswordResetEligibility {
  now: Date;
  expiresAt: Date;
  consumedAt: Date | null;
  accountStatus: "ACTIVE" | "DISABLED";
  emailVerifiedAt: Date | null;
}

/** A reset token is usable only while live and owned by an active, verified account. */
export function canConsumeCustomerPasswordResetToken(
  input: CustomerPasswordResetEligibility,
): boolean {
  return (
    input.accountStatus === "ACTIVE" &&
    input.emailVerifiedAt instanceof Date &&
    Number.isFinite(input.emailVerifiedAt.getTime()) &&
    isCustomerAuthTokenLive({
      now: input.now,
      expiresAt: input.expiresAt,
      consumedAt: input.consumedAt,
    })
  );
}

export interface CustomerPasswordResetRecord {
  id: string;
  customerAccountId: string;
  expiresAt: Date;
  consumedAt: Date | null;
  customerAccount: {
    email: string;
    status: "ACTIVE" | "DISABLED";
    emailVerifiedAt: Date | null;
    customer: { name: string };
  };
}

interface TokenUpdateWhere {
  id?: string;
  tokenHash?: string;
  customerAccountId?: string;
  purpose: "PASSWORD_RESET";
  consumedAt: null;
  expiresAt?: { gt: Date };
}

/** Minimal transaction port; this keeps the security-critical sequence unit-testable. */
export interface CustomerPasswordResetTransaction {
  customerAuthToken: {
    findFirst(args: {
      where: {
        tokenHash: string;
        purpose: "PASSWORD_RESET";
        consumedAt: null;
        expiresAt: { gt: Date };
      };
      select: {
        id: true;
        customerAccountId: true;
        expiresAt: true;
        consumedAt: true;
        customerAccount: {
          select: {
            email: true;
            status: true;
            emailVerifiedAt: true;
            customer: { select: { name: true } };
          };
        };
      };
    }): Promise<CustomerPasswordResetRecord | null>;
    updateMany(args: {
      where: TokenUpdateWhere;
      data: { consumedAt: Date };
    }): Promise<{ count: number }>;
  };
  customerAccount: {
    updateMany(args: {
      where: {
        id: string;
        status: "ACTIVE";
        emailVerifiedAt: { not: null };
      };
      data: { passwordHash: string; passwordChangedAt: Date };
    }): Promise<{ count: number }>;
  };
  customerSession: {
    deleteMany(args: { where: { customerAccountId: string } }): Promise<{ count: number }>;
  };
}

export interface ConsumedCustomerPasswordReset {
  tokenRecordId: string;
  customerAccountId: string;
  email: string;
  displayName: string;
}

/**
 * Consumes a reset token, changes the password and revokes all sessions in
 * the caller's database transaction. A thrown account-update failure rolls
 * token consumption back with the transaction.
 */
export async function consumeCustomerPasswordResetToken(
  tx: CustomerPasswordResetTransaction,
  input: { tokenHash: string; passwordHash: string; now: Date },
): Promise<ConsumedCustomerPasswordReset | null> {
  const record = await tx.customerAuthToken.findFirst({
    where: {
      tokenHash: input.tokenHash,
      purpose: "PASSWORD_RESET",
      consumedAt: null,
      expiresAt: { gt: input.now },
    },
    select: {
      id: true,
      customerAccountId: true,
      expiresAt: true,
      consumedAt: true,
      customerAccount: {
        select: {
          email: true,
          status: true,
          emailVerifiedAt: true,
          customer: { select: { name: true } },
        },
      },
    },
  });

  if (!record || !canConsumeCustomerPasswordResetToken({
    now: input.now,
    expiresAt: record.expiresAt,
    consumedAt: record.consumedAt,
    accountStatus: record.customerAccount.status,
    emailVerifiedAt: record.customerAccount.emailVerifiedAt,
  })) {
    return null;
  }

  const consumed = await tx.customerAuthToken.updateMany({
    where: {
      id: record.id,
      tokenHash: input.tokenHash,
      purpose: "PASSWORD_RESET",
      consumedAt: null,
      expiresAt: { gt: input.now },
    },
    data: { consumedAt: input.now },
  });
  if (consumed.count !== 1) return null;

  const changed = await tx.customerAccount.updateMany({
    where: {
      id: record.customerAccountId,
      status: "ACTIVE",
      emailVerifiedAt: { not: null },
    },
    data: {
      passwordHash: input.passwordHash,
      passwordChangedAt: input.now,
    },
  });
  if (changed.count !== 1) {
    throw new Error("Customer password reset could not be completed atomically.");
  }

  await tx.customerAuthToken.updateMany({
    where: {
      customerAccountId: record.customerAccountId,
      purpose: "PASSWORD_RESET",
      consumedAt: null,
    },
    data: { consumedAt: input.now },
  });
  await tx.customerSession.deleteMany({
    where: { customerAccountId: record.customerAccountId },
  });

  return {
    tokenRecordId: record.id,
    customerAccountId: record.customerAccountId,
    email: record.customerAccount.email,
    displayName: record.customerAccount.customer.name,
  };
}
