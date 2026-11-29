import { z } from "zod";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import { customerAuthClientIp, customerAuthJson, readCustomerAuthJson } from "@/lib/customer-auth-http";
import { normalizeCustomerEmail } from "@/lib/customer-auth-token-core";
import { checkRateLimit } from "@/lib/rate-limit";
import { registerCustomer } from "@/lib/customer-registration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254).transform(normalizeCustomerEmail),
  password: z.string().refine(
    (value) => value.trim().length > 0 && Buffer.byteLength(value, "utf8") >= 12 && Buffer.byteLength(value, "utf8") <= 128,
    "Password must contain 12–128 UTF-8 bytes.",
  ),
  phone: z.string().trim().min(7).max(30).optional(),
}).strict();

const genericResponse = {
  ok: true,
  message: "If registration can be completed for this address, a verification email will be sent.",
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
    `customer-register:ip:${customerAuthClientIp(request)}`, 5, 15 * 60 * 1000,
  );
  if (ipLimit.unavailable) {
    return customerAuthJson({ error: "Request protection is temporarily unavailable. Please try again shortly." }, 503, { "Retry-After": "30" });
  }
  if (!ipLimit.allowed) {
    return customerAuthJson({ error: "Too many requests. Please wait before trying again." }, 429, { "Retry-After": String(ipLimit.retryAfterSeconds) });
  }

  const body = await readCustomerAuthJson(request);
  if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

  const parsed = registrationSchema.safeParse(body.value);
  if (!parsed.success) {
    return customerAuthJson(
      { error: "Please check your details. Passwords must contain 12–128 UTF-8 bytes." },
      400,
    );
  }

  const emailLimit = await checkRateLimit(
    `customer-register:email:${parsed.data.email}`, 3, 60 * 60 * 1000,
  );
  if (emailLimit.unavailable) {
    return customerAuthJson({ error: "Request protection is temporarily unavailable. Please try again shortly." }, 503, { "Retry-After": "30" });
  }
  if (!emailLimit.allowed) {
    return customerAuthJson(genericResponse, 202, { "Retry-After": String(emailLimit.retryAfterSeconds) });
  }

  try {
    await registerCustomer(parsed.data);
    return customerAuthJson(genericResponse, 202);
  } catch {
    console.error("Customer registration could not be completed.");
    return customerAuthJson({ error: "Customer registration is temporarily unavailable." }, 503, { "Retry-After": "30" });
  }
}
