import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import {
  customerAuthClientIp,
  customerAuthJson,
  readCustomerAuthJson,
} from "@/lib/customer-auth-http";
import { normalizeCustomerEmail } from "@/lib/customer-auth-token-core";
import { checkRateLimit } from "@/lib/rate-limit";
import { requestCustomerPasswordReset } from "@/lib/customer-password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const forgotPasswordSchema = z.object({
  email: z.email().max(254).transform(normalizeCustomerEmail),
}).strict();

const genericResponse = {
  ok: true,
  message: "If an active verified account exists for this address, a password reset email will be sent.",
};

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

  const ipLimit = await checkRateLimit(
    `customer-password-reset-request:ip:${customerAuthClientIp(request)}`,
    5,
    15 * 60 * 1000,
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
      { error: "Too many requests. Please wait before trying again." },
      429,
      { "Retry-After": String(ipLimit.retryAfterSeconds) },
    );
  }

  const body = await readCustomerAuthJson(request);
  if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

  const parsed = forgotPasswordSchema.safeParse(body.value);
  if (!parsed.success) {
    return customerAuthJson({ error: "Enter a valid email address." }, 400);
  }

  const emailLimit = await checkRateLimit(
    `customer-password-reset-request:email:${parsed.data.email}`,
    3,
    60 * 60 * 1000,
  );
  if (emailLimit.unavailable) {
    return customerAuthJson(
      { error: "Request protection is temporarily unavailable. Please try again shortly." },
      503,
      { "Retry-After": "30" },
    );
  }
  if (!emailLimit.allowed) {
    return customerAuthJson(genericResponse, 202, {
      "Retry-After": String(emailLimit.retryAfterSeconds),
    });
  }

  try {
    await requestCustomerPasswordReset(parsed.data.email);
    return customerAuthJson(genericResponse, 202);
  } catch {
    console.error("Customer password-reset request could not be completed.");
    return customerAuthJson(
      { error: "Password recovery is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
