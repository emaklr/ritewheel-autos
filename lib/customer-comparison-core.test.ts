import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOMER_COMPARISON_LIMIT,
  getNextCustomerComparisonPosition,
  isValidCustomerComparisonSlug,
} from "./customer-comparison-core";

test("comparison is capped at three slots", () => {
  assert.equal(CUSTOMER_COMPARISON_LIMIT, 3);
  assert.equal(getNextCustomerComparisonPosition([]), 0);
  assert.equal(getNextCustomerComparisonPosition([0]), 1);
  assert.equal(getNextCustomerComparisonPosition([0, 1]), 2);
  assert.equal(getNextCustomerComparisonPosition([0, 1, 2]), null);
});
test("uses the first free slot when an entry is removed", () => {
  assert.equal(getNextCustomerComparisonPosition([0, 2]), 1);
  assert.equal(getNextCustomerComparisonPosition([1, 2]), 0);
});
test("validates slot input and normalized catalogue slugs", () => {
  assert.equal(getNextCustomerComparisonPosition([-1, 4, 1]), 0);
  assert.equal(isValidCustomerComparisonSlug("bmw-x6"), true);
  assert.equal(isValidCustomerComparisonSlug("AB"), false);
  assert.equal(isValidCustomerComparisonSlug("../admin"), false);
  assert.equal(isValidCustomerComparisonSlug("a".repeat(101)), false);
});
