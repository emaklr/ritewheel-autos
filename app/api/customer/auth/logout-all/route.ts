import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import {
  clearCustomerSessionCookie,
  getCurrentCustomer,
  revokeAllCustomerSessions,
} from "@/lib/customer-auth";
import { customerAuthJson } from "@/lib/customer-auth-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }

  try {
    const customer = await getCurrentCustomer();
    if (customer) {
      await revokeAllCustomerSessions(customer.id);
    }

    // Clear even when the presented session is already expired or invalid.
    const response = customerAuthJson({ ok: true });
    await clearCustomerSessionCookie(response);
    return response;
  } catch {
    console.error("Customer sign-out-all could not be completed.");
    return customerAuthJson(
      { error: "Sign-out is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
