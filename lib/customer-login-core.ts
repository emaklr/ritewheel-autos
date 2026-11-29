export type CustomerAccountLoginStatus = "ACTIVE" | "DISABLED";

export interface CustomerLoginEligibility {
  passwordMatches: boolean;
  status: CustomerAccountLoginStatus;
  emailVerifiedAt: Date | null;
}

/** A browser session may be created only after correct credentials and email verification. */
export function canCreateCustomerLoginSession(
  account: CustomerLoginEligibility,
): boolean {
  return (
    account.passwordMatches &&
    account.status === "ACTIVE" &&
    account.emailVerifiedAt instanceof Date &&
    Number.isFinite(account.emailVerifiedAt.getTime())
  );
}
