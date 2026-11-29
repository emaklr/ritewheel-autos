import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { clearCustomerSessionCookie } from "@/lib/customer-auth";
import { customerAuthJson } from "@/lib/customer-auth-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }

  const response = customerAuthJson({ ok: true });
  try {
    await clearCustomerSessionCookie(response);
    return response;
  } catch {
    console.error("Customer sign-out could not be completed.");
    return customerAuthJson(
      { error: "Sign-out is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
