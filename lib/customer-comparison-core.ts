export const CUSTOMER_COMPARISON_LIMIT = 3;
export const CUSTOMER_COMPARISON_SLUG_PATTERN = /^[a-z0-9-]{3,100}$/;
export function isValidCustomerComparisonSlug(value: string): boolean {
  return CUSTOMER_COMPARISON_SLUG_PATTERN.test(value);
}
export function getNextCustomerComparisonPosition(positions: number[]): number | null {
  const occupied = new Set(positions.filter((position) =>
    Number.isInteger(position) && position >= 0 && position < CUSTOMER_COMPARISON_LIMIT
  ));
  for (let position = 0; position < CUSTOMER_COMPARISON_LIMIT; position += 1) {
    if (!occupied.has(position)) return position;
  }
  return null;
}
