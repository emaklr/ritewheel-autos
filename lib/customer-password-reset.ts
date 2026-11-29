import "server-only";

import { getPrismaClient } from "@/lib/db";
import {
  hashCustomerAuthToken,
  isCustomerAuthTokenWellFormed,
  normalizeCustomerEmail,
} from "@/lib/customer-auth-token-core";
import { hashCustomerPassword } from "@/lib/customer-password";
import { issueCustomerAuthToken } from "@/lib/customer-auth-tokens";
import { consumeCustomerPasswordResetToken } from "@/lib/customer-password-reset-core";
import {
  sendCustomerPasswordResetEmail,
  sendCustomerSecurityNotificationEmail,
} from "@/lib/email/customer-auth-email";

/** Unknown, disabled and unverified addresses all complete without disclosure. */
export async function requestCustomerPasswordReset(emailInput: string): Promise<void> {
  const email = normalizeCustomerEmail(emailInput);
  const account = await getPrismaClient().customerAccount.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      status: true,
      emailVerifiedAt: true,
      customer: { select: { name: true } },
    },
  });

  if (!account || account.status !== "ACTIVE" || !account.emailVerifiedAt) return;

  let issued;
  try {
    issued = await issueCustomerAuthToken(account.id, "PASSWORD_RESET");
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "The customer account is not eligible for this authentication token."
    ) return;
    throw error;
  }

  try {
    await sendCustomerPasswordResetEmail({
      to: account.email,
      displayName: account.customer.name,
      token: issued.token,
      tokenRecordId: issued.tokenRecordId,
    });
  } catch {
    // Keep the token live; a later request can safely issue a replacement.
    console.error("Customer password-reset email delivery failed.");
  }
}

/**
 * Changes the password only after an atomic, purpose-bound reset-token
 * consumption. All browser sessions and other pending reset links are revoked.
 */
export async function resetCustomerPassword(
  token: string,
  newPassword: string,
): Promise<boolean> {
  if (!isCustomerAuthTokenWellFormed(token)) return false;

  const passwordHash = await hashCustomerPassword(newPassword);
  const tokenHash = hashCustomerAuthToken(token);
  const now = new Date();
  const prisma = getPrismaClient();

  const result = await prisma.$transaction(
    (tx) => consumeCustomerPasswordResetToken(tx, {
      tokenHash,
      passwordHash,
      now,
    }),
    { isolationLevel: "Serializable" },
  );

  if (!result) return false;

  try {
    await sendCustomerSecurityNotificationEmail({
      to: result.email,
      displayName: result.displayName,
      event: "PASSWORD_CHANGED",
      eventId: result.tokenRecordId,
      occurredAt: now,
    });
  } catch {
    // The credential change is committed; notification delivery must not undo it.
    console.error("Customer password-change notification delivery failed.");
  }

  return true;
}
