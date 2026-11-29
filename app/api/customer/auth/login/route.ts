import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import {
  customerAuthClientIp,
  customerAuthJson,
  readCustomerAuthJson,
} from "@/lib/customer-auth-http";
import { normalizeCustomerEmail } from "@/lib/customer-auth-token-core";
import { canCreateCustomerLoginSession } from "@/lib/customer-login-core";
import {
  createCustomerSession,
  setCustomerSessionCookie,
} from "@/lib/customer-auth";
import { hashCustomerPassword, verifyCustomerPassword } from "@/lib/customer-password";
import { getPrismaClient } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.email().max(254).transform(normalizeCustomerEmail),
  password: z.string().refine(
    (value) => Buffer.byteLength(value, "utf8") > 0 && Buffer.byteLength(value, "utf8") <= 128,
    "Password is too long.",
  ),
}).strict();

const invalidCredentials = {
  error: "Email or password is incorrect.",
};

async function checkLoginLimit(key: string, limit: number) {
  return checkRateLimit(key, limit, 15 * 60 * 1000);
}

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }
  if (!isCustomerAuthFeatureEnabled()) {
    return customerAuthJson(
      { error: "Customer accounts are temporarily unavailable." },
      503,
      { "Retry-After": "60" },
    );
  }

  const ipLimit = await checkLoginLimit(
    `customer-login:ip:${customerAuthClientIp(request)}`,
    10,
  );
  if (ipLimit.unavailable) {
    return customerAuthJson(
      { error: "Request protection is temporarily unavailable. Please try again shortly." },
      503,
      { "Retry-After": "30" },
    );
  }
  if (!ipLimit.allowed) {
    return customerAuthJson(
      { error: "Too many sign-in attempts. Please wait before trying again." },
      429,
      { "Retry-After": String(ipLimit.retryAfterSeconds) },
    );
  }

  const body = await readCustomerAuthJson(request);
  if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

  const parsed = loginSchema.safeParse(body.value);
  if (!parsed.success) {
    return customerAuthJson(invalidCredentials, 401);
  }

  const emailLimit = await checkLoginLimit(
    `customer-login:email:${parsed.data.email}`,
    5,
  );
  if (emailLimit.unavailable) {
    return customerAuthJson(
      { error: "Request protection is temporarily unavailable. Please try again shortly." },
      503,
      { "Retry-After": "30" },
    );
  }
  if (!emailLimit.allowed) {
    return customerAuthJson(
      { error: "Email or password is incorrect." },
      401,
      { "Retry-After": String(emailLimit.retryAfterSeconds) },
    );
  }

  try {
    const prisma = getPrismaClient();
    const account = await prisma.customerAccount.findUnique({
      where: { email: parsed.data.email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        status: true,
        emailVerifiedAt: true,
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Do comparable Argon2id work for unknown addresses. Do not disclose
    // whether the address exists, the account is disabled, or email is unverified.
    const passwordMatches = account
      ? await verifyCustomerPassword(parsed.data.password, account.passwordHash)
      : (await hashCustomerPassword("Ritewheel customer login timing check")).length > 0;

    if (!account || !canCreateCustomerLoginSession({
      passwordMatches,
      status: account.status,
      emailVerifiedAt: account.emailVerifiedAt,
    })) {
      return customerAuthJson(invalidCredentials, 401);
    }

    const updated = await prisma.customerAccount.updateMany({
      where: {
        id: account.id,
        status: "ACTIVE",
        emailVerifiedAt: { not: null },
      },
      data: { lastLoginAt: new Date() },
    });
    if (updated.count !== 1) {
      return customerAuthJson(invalidCredentials, 401);
    }

    // createCustomerSession re-checks that the account remains active and verified.
    const token = await createCustomerSession(account.id);
    const response = customerAuthJson({
      ok: true,
      customer: {
        id: account.customer.id,
        name: account.customer.name,
        email: account.email,
      },
    });
    setCustomerSessionCookie(response, token);
    return response;
  } catch {
    console.error("Customer sign-in could not be completed.");
    return customerAuthJson(
      { error: "Sign-in is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
