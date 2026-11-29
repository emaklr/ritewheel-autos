export const CUSTOMER_GARAGE_SLUG_PATTERN = /^[a-z0-9-]{3,100}$/;

export type CustomerGarageInventoryStatus =
  | "DRAFT"
  | "AVAILABLE"
  | "RESERVED"
  | "SOLD"
  | "ARCHIVED";

export type CustomerGaragePublicStatus =
  | "AVAILABLE"
  | "RESERVED"
  | "SOLD"
  | "UNAVAILABLE";

export function isValidCustomerGarageSlug(value: string): boolean {
  return CUSTOMER_GARAGE_SLUG_PATTERN.test(value);
}

/**
 * Only published inventory records that are currently public can be added.
 * Existing saved records are not removed when their status later changes.
 */
export function canSaveCustomerGarageVehicle(input: {
  publishedAt: Date | null;
  status: CustomerGarageInventoryStatus;
}): boolean {
  return (
    input.publishedAt !== null &&
    (input.status === "AVAILABLE" ||
      input.status === "RESERVED" ||
      input.status === "SOLD")
  );
}

/** Map internal inventory states to a customer-safe Garage status. */
export function getCustomerGaragePublicStatus(input: {
  publishedAt: Date | null;
  status: CustomerGarageInventoryStatus;
}): CustomerGaragePublicStatus {
  if (input.publishedAt === null || input.status === "DRAFT" || input.status === "ARCHIVED") {
    return "UNAVAILABLE";
  }

  if (
    input.status === "AVAILABLE" ||
    input.status === "RESERVED" ||
    input.status === "SOLD"
  ) {
    return input.status;
  }

  return "UNAVAILABLE";
}
