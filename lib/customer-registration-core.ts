export interface CustomerRegistrationMatch {
  id: string;
  name: string;
  phone: string | null;
  account: { id: string } | null;
}

export interface CustomerRegistrationIdentity {
  name: string;
  phone?: string;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizePhone(value: string | null | undefined): string {
  return value?.replace(/\D/g, "") ?? "";
}

/**
 * Select an existing CRM Customer only when one exact-email candidate exists,
 * is not already linked to an account, and has no conflicting identity details.
 */
export function chooseReusableCustomerCandidate(
  matches: readonly CustomerRegistrationMatch[],
  submitted: CustomerRegistrationIdentity,
): CustomerRegistrationMatch | null {
  if (matches.length !== 1) return null;

  const candidate = matches[0];
  if (candidate.account) return null;
  if (normalizeName(candidate.name) !== normalizeName(submitted.name)) return null;

  const storedPhone = normalizePhone(candidate.phone);
  const submittedPhone = normalizePhone(submitted.phone);
  if (storedPhone && submittedPhone && storedPhone !== submittedPhone) return null;

  return candidate;
}
