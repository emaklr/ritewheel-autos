import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import {
  customerAuthClientIp,
  customerAuthJson,
  readCustomerAuthJson,
} from "@/lib/customer-auth-http";
import {
  hashCustomerAuthToken,
  isCustomerAuthTokenWellFormed,
} from "@/lib/customer-auth-token-core";
import {
  CUSTOMER_PASSWORD_MAX_BYTES,
  CUSTOMER_PASSWORD_MIN_BYTES,
} from "@/lib/customer-password";
import { resetCustomerPassword } from "@/lib/customer-password-reset";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resetPasswordSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().refine(
    (value) =>
      value.trim().length > 0 &&
      Buffer.byteLength(value, "utf8") >= CUSTOMER_PASSWORD_MIN_BYTES &&
      Buffer.byteLength(value, "utf8") <= CUSTOMER_PASSWORD_MAX_BYTES,
    "Password must contain 12–128 UTF-8 bytes.",
  ),
}).strict();

const invalidTokenResponse = {
  error: "This password reset link is invalid or has expired. Request a new link and try again.",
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
    `customer-password-reset:ip:${customerAuthClientIp(request)}`,
    10,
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

  const parsed = resetPasswordSchema.safeParse(body.value);
  if (!parsed.success || !isCustomerAuthTokenWellFormed(parsed.data?.token ?? "")) {
    return customerAuthJson(invalidTokenResponse, 400);
  }

  const tokenLimit = await checkRateLimit(
    `customer-password-reset:token:${hashCustomerAuthToken(parsed.data.token)}`,
    5,
    60 * 60 * 1000,
  );
  if (tokenLimit.unavailable) {
    return customerAuthJson(
      { error: "Request protection is temporarily unavailable. Please try again shortly." },
      503,
      { "Retry-After": "30" },
    );
  }
  if (!tokenLimit.allowed) {
    return customerAuthJson(invalidTokenResponse, 400, {
      "Retry-After": String(tokenLimit.retryAfterSeconds),
    });
  }

  try {
    const reset = await resetCustomerPassword(
      parsed.data.token,
      parsed.data.password,
    );
    if (!reset) return customerAuthJson(invalidTokenResponse, 400);

    return customerAuthJson({
      ok: true,
      message: "Your password has been reset. Sign in with your new password.",
    });
  } catch {
    console.error("Customer password reset could not be completed.");
    return customerAuthJson(
      { error: "Password reset is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
