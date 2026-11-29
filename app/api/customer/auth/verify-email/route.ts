import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import { customerAuthClientIp, customerAuthJson, readCustomerAuthJson } from "@/lib/customer-auth-http";
import { hashCustomerAuthToken, isCustomerAuthTokenWellFormed } from "@/lib/customer-auth-token-core";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyCustomerEmailToken } from "@/lib/customer-auth-tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const verificationSchema = z.object({
  token: z.string().refine(isCustomerAuthTokenWellFormed, "Invalid verification token."),
}).strict();

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }
  if (!isCustomerAuthFeatureEnabled()) {
    return customerAuthJson({ error: "Customer accounts are temporarily unavailable." }, 503, { "Retry-After": "60" });
  }

  const ipLimit = await checkRateLimit(
    `customer-verification:ip:${customerAuthClientIp(request)}`, 10, 15 * 60 * 1000,
  );
  if (ipLimit.unavailable) {
    return customerAuthJson({ error: "Request protection is temporarily unavailable. Please try again shortly." }, 503, { "Retry-After": "30" });
  }
  if (!ipLimit.allowed) {
    return customerAuthJson({ error: "Too many attempts. Please wait before trying again." }, 429, { "Retry-After": String(ipLimit.retryAfterSeconds) });
  }

  const body = await readCustomerAuthJson(request);
  if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

  const parsed = verificationSchema.safeParse(body.value);
  if (!parsed.success) {
    return customerAuthJson({ error: "This verification link is invalid or has expired. Request a new one and try again." }, 400);
  }

  const tokenLimit = await checkRateLimit(
    `customer-verification:token:${hashCustomerAuthToken(parsed.data.token)}`, 5, 15 * 60 * 1000,
  );
  if (tokenLimit.unavailable) {
    return customerAuthJson({ error: "Request protection is temporarily unavailable. Please try again shortly." }, 503, { "Retry-After": "30" });
  }
  if (!tokenLimit.allowed) {
    return customerAuthJson({ error: "Too many attempts. Request a new verification link." }, 429, { "Retry-After": String(tokenLimit.retryAfterSeconds) });
  }

  try {
    const verified = await verifyCustomerEmailToken(parsed.data.token);
    if (!verified) {
      return customerAuthJson({ error: "This verification link is invalid or has expired. Request a new one and try again." }, 400);
    }
    // Verification intentionally does not create a browser session.
    return customerAuthJson({ ok: true, message: "Your email address has been verified. You can now sign in." });
  } catch {
    console.error("Customer email verification could not be completed.");
    return customerAuthJson({ error: "Email verification is temporarily unavailable. Please try again." }, 503);
  }
}
