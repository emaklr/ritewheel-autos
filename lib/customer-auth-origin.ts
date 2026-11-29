import "server-only";

import { checkCustomerAuthMutationOrigin } from "@/lib/customer-auth-origin-core";

/**
 * Future customer-auth POST/PATCH/DELETE handlers must call this before
 * reading or mutating cookie-authenticated state. Missing APP_URL fails closed.
 */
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
