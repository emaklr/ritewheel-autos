import "server-only";

import { checkCustomerAuthMutationOrigin } from "@/lib/customer-auth-origin-core";

/** Strict Origin guard for every public customer-auth mutation route. */
export function isAllowedCustomerAuthMutation(request: Request): boolean {
  const appUrl = process.env.APP_URL;
  if (!appUrl) return false;

  return checkCustomerAuthMutationOrigin({
    origin: request.headers.get("origin"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    appUrl,
    nodeEnv: process.env.NODE_ENV,
  }).allowed;
}
