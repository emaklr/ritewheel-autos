import { validateCanonicalAppUrl } from "@/lib/email/email-config";

export type CustomerAuthOriginFailure =
  | "missing_origin"
  | "invalid_app_url"
  | "invalid_origin"
  | "origin_mismatch"
  | "fetch_site_mismatch";

export type CustomerAuthOriginResult =
  | { allowed: true }
  | { allowed: false; reason: CustomerAuthOriginFailure };

/**
 * Strict origin policy for future cookie-authenticated customer mutations.
 * An exact Origin is mandatory; Sec-Fetch-Site, when supplied, must be
 * same-origin. Same-site is not sufficient because it includes sibling hosts.
 */
export function checkCustomerAuthMutationOrigin(input: {
  origin: string | null;
  secFetchSite?: string | null;
  appUrl: string;
  nodeEnv: string | undefined;
}): CustomerAuthOriginResult {
  let expectedOrigin: string;
  try {
    expectedOrigin = validateCanonicalAppUrl(input.appUrl, input.nodeEnv);
  } catch {
    return { allowed: false, reason: "invalid_app_url" };
  }

  if (!input.origin || input.origin === "null") {
    return { allowed: false, reason: "missing_origin" };
  }

  if (
    input.secFetchSite &&
    input.secFetchSite.toLowerCase() !== "same-origin"
  ) {
    return { allowed: false, reason: "fetch_site_mismatch" };
  }

  let actualOrigin: string;
  try {
    const parsed = new URL(input.origin);
    if (
      parsed.origin !== input.origin ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    ) {
      return { allowed: false, reason: "invalid_origin" };
    }
    actualOrigin = parsed.origin;
  } catch {
    return { allowed: false, reason: "invalid_origin" };
  }

  if (actualOrigin !== expectedOrigin) {
    return { allowed: false, reason: "origin_mismatch" };
  }

  return { allowed: true };
}
