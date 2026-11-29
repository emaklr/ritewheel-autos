import "server-only";

import { getPrismaClient } from "@/lib/db";
import {
  createCustomerAuthToken,
  getCustomerAuthTokenExpiry,
  hashCustomerAuthToken,
  normalizeCustomerEmail,
} from "@/lib/customer-auth-token-core";
import { hashCustomerPassword } from "@/lib/customer-password";
import { issueCustomerAuthToken } from "@/lib/customer-auth-tokens";
import { sendCustomerVerificationEmail } from "@/lib/email/customer-auth-email";

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizePhone(value: string | null | undefined): string {
  return value?.replace(/\D/g, "") ?? "";
}

function canReuseCustomer(input: {
  storedName: string;
  storedPhone: string | null;
  submittedName: string;
  submittedPhone?: string;
}): boolean {
  if (normalizeName(input.storedName) !== normalizeName(input.submittedName)) return false;
  const storedPhone = normalizePhone(input.storedPhone);
  const submittedPhone = normalizePhone(input.submittedPhone);
  return !storedPhone || !submittedPhone || storedPhone === submittedPhone;
}

function isUniqueConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && (error as { code?: unknown }).code === "P2002";
}

/**
 * Creates the pending Customer, CustomerAccount and verification token in one
 * transaction. A CRM Customer is reused only for one exact email match whose
 * available name/phone details do not conflict; ambiguous records are not merged.
 */
export async function registerCustomer(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<void> {
  const email = normalizeCustomerEmail(input.email);
  const passwordHash = await hashCustomerPassword(input.password);
  const token = createCustomerAuthToken();
  const tokenHash = hashCustomerAuthToken(token);
  const now = new Date();
  const expiresAt = getCustomerAuthTokenExpiry("EMAIL_VERIFICATION", now);
  const prisma = getPrismaClient();

  let issued: { customerAccountId: string; displayName: string; tokenRecordId: string } | null;

  try {
    issued = await prisma.$transaction(async (tx) => {
      const existing = await tx.customerAccount.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing) return null;

      const matches = await tx.customer.findMany({
        where: { emailNormalized: email },
        select: { id: true, name: true, phone: true },
        take: 2,
      });

      const reusable = matches.length === 1 && canReuseCustomer({
        storedName: matches[0].name,
        storedPhone: matches[0].phone,
        submittedName: input.name,
        submittedPhone: input.phone,
      }) ? matches[0] : null;

      const customer = reusable
        ? reusable
        : await tx.customer.create({
            data: {
              name: input.name,
              email,
              emailNormalized: email,
              phone: input.phone ?? null,
            },
            select: { id: true, name: true },
          });

      const account = await tx.customerAccount.create({
        data: {
          customerId: customer.id,
          email,
          passwordHash,
          status: "ACTIVE",
        },
        select: { id: true },
      });

      const tokenRecord = await tx.customerAuthToken.create({
        data: {
          customerAccountId: account.id,
          tokenHash,
          purpose: "EMAIL_VERIFICATION",
          expiresAt,
          createdAt: now,
        },
        select: { id: true },
      });

      return {
        customerAccountId: account.id,
        displayName: customer.name,
        tokenRecordId: tokenRecord.id,
      };
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (isUniqueConflict(error)) {
      const concurrent = await prisma.customerAccount.findUnique({
        where: { email },
        select: { id: true },
      });
      if (concurrent) return;
    }
    throw error;
  }

  if (!issued) return;

  try {
    await sendCustomerVerificationEmail({
      to: email,
      displayName: issued.displayName,
      token,
      tokenRecordId: issued.tokenRecordId,
    });
  } catch {
    // The token remains live and can be replaced by the resend endpoint.
    // Never log the recipient, token, URL, provider response or credentials.
    console.error("Customer verification email delivery failed.");
  }
}

/** Replaces the previous link only for an active, unverified account. */
export async function resendCustomerVerification(emailInput: string): Promise<void> {
  const email = normalizeCustomerEmail(emailInput);
  const prisma = getPrismaClient();
  const account = await prisma.customerAccount.findUnique({
    where: { email },
    select: {
      id: true,
      status: true,
      emailVerifiedAt: true,
      email: true,
      customer: { select: { name: true } },
    },
  });

  if (!account || account.status !== "ACTIVE" || account.emailVerifiedAt) return;

  const issued = await issueCustomerAuthToken(account.id, "EMAIL_VERIFICATION");
  try {
    await sendCustomerVerificationEmail({
      to: account.email,
      displayName: account.customer.name,
      token: issued.token,
      tokenRecordId: issued.tokenRecordId,
    });
  } catch {
    console.error("Customer verification email delivery failed.");
  }
}
