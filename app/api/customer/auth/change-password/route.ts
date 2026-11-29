import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import { getCurrentCustomer, clearCustomerSessionCookie } from "@/lib/customer-auth";
import { customerAuthClientIp, customerAuthJson, readCustomerAuthJson } from "@/lib/customer-auth-http";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPrismaClient } from "@/lib/db";
import { verifyCustomerPassword, hashCustomerPassword, CUSTOMER_PASSWORD_MIN_BYTES, CUSTOMER_PASSWORD_MAX_BYTES } from "@/lib/customer-password";
import { changeCustomerPasswordAtomically } from "@/lib/customer-password-change-core";
import { sendCustomerSecurityNotificationEmail } from "@/lib/email/customer-auth-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().refine((value) => value.trim().length > 0 && Buffer.byteLength(value, "utf8") >= CUSTOMER_PASSWORD_MIN_BYTES && Buffer.byteLength(value, "utf8") <= CUSTOMER_PASSWORD_MAX_BYTES, "Password must contain 12–128 UTF-8 bytes."),
}).strict();

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  if (!isCustomerAuthFeatureEnabled()) return customerAuthJson({ error: "Customer accounts are temporarily unavailable." }, 503, { "Retry-After": "60" });

  const customer = await getCurrentCustomer();
  if (!customer) return customerAuthJson({ error: "Please sign in to change your password." }, 401);

  const ipLimit = await checkRateLimit(`customer-password-change:ip:${customerAuthClientIp(request)}`, 5, 15 * 60 * 1000);
  if (ipLimit.unavailable) return customerAuthJson({ error: "Request protection is temporarily unavailable." }, 503, { "Retry-After": "30" });
  if (!ipLimit.allowed) return customerAuthJson({ error: "Too many requests. Please wait before trying again." }, 429, { "Retry-After": String(ipLimit.retryAfterSeconds) });

  const accountLimit = await checkRateLimit(`customer-password-change:account:${customer.id}`, 5, 60 * 60 * 1000);
  if (accountLimit.unavailable) return customerAuthJson({ error: "Request protection is temporarily unavailable." }, 503, { "Retry-After": "30" });
  if (!accountLimit.allowed) return customerAuthJson({ error: "Too many requests. Please wait before trying again." }, 429, { "Retry-After": String(accountLimit.retryAfterSeconds) });

  const body = await readCustomerAuthJson(request);
  if (!body.ok) return customerAuthJson({ error: body.message }, body.status);
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return customerAuthJson({ error: "Enter your current password and a new password of 12–128 UTF-8 bytes." }, 400);
  if (parsed.data.currentPassword === parsed.data.newPassword) return customerAuthJson({ error: "Your new password must be different from your current password." }, 400);

  try {
    const prisma = getPrismaClient();
    const account = await prisma.customerAccount.findFirst({
      where: { id: customer.id, status: "ACTIVE", emailVerifiedAt: { not: null } },
      select: { id: true, email: true, passwordHash: true, customer: { select: { name: true } } },
    });
    if (!account || !(await verifyCustomerPassword(parsed.data.currentPassword, account.passwordHash))) {
      return customerAuthJson({ error: "Your current password is incorrect." }, 400);
    }

    const passwordHash = await hashCustomerPassword(parsed.data.newPassword);
    const now = new Date();
    const changed = await prisma.$transaction(
      (tx) => changeCustomerPasswordAtomically(tx, { customerAccountId: account.id, passwordHash, now }),
      { isolationLevel: "Serializable" },
    );
    if (!changed) return customerAuthJson({ error: "Your password could not be changed. Please sign in and try again." }, 409);

    try {
      await sendCustomerSecurityNotificationEmail({
        to: account.email,
        displayName: account.customer.name,
        event: "PASSWORD_CHANGED",
        eventId: `password-change:${account.id}:${now.toISOString()}`,
        occurredAt: now,
      });
    } catch {
      console.error("Customer password-change notification delivery failed.");
    }

    const response = customerAuthJson({ ok: true, message: "Password changed. Please sign in again." });
    await clearCustomerSessionCookie(response);
    return response;
  } catch {
    console.error("Customer password change could not be completed.");
    return customerAuthJson({ error: "Password change is temporarily unavailable. Please try again." }, 503, { "Retry-After": "30" });
  }
}
