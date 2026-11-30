import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_CUSTOMER_VEHICLE_PREFERENCES,
  customerVehiclePreferencesSchema,
  normalizeCustomerVehiclePreferences,
} from "./customer-vehicle-preferences-core";

test("supports an empty preferences record without requiring optional values", () => {
  const parsed = customerVehiclePreferencesSchema.parse({});
  assert.deepEqual(parsed, EMPTY_CUSTOMER_VEHICLE_PREFERENCES);
});

test("trims labels, collapses whitespace and removes case-insensitive duplicates", () => {
  const parsed = customerVehiclePreferencesSchema.parse({
    preferredMakes: ["  Mercedes   Benz ", "mercedes benz", "BMW"],
    preferredBodyTypes: ["SUV", " suv ", "Sports Utility Vehicle"],
  });
  const normalized = normalizeCustomerVehiclePreferences(parsed);

  assert.deepEqual(normalized.preferredMakes, ["Mercedes Benz", "BMW"]);
  assert.deepEqual(normalized.preferredBodyTypes, ["SUV", "Sports Utility Vehicle"]);
});

test("requires an explicit currency whenever a budget bound is set", () => {
  assert.equal(customerVehiclePreferencesSchema.safeParse({
    minBudget: "10000000",
  }).success, false);

  assert.equal(customerVehiclePreferencesSchema.safeParse({
    minBudget: null,
    maxBudget: null,
    budgetCurrency: "NGN",
  }).success, false);

  assert.equal(customerVehiclePreferencesSchema.safeParse({
    minBudget: "10000000",
    maxBudget: "25000000.50",
    budgetCurrency: "NGN",
  }).success, true);
});

test("compares decimal budgets without floating-point rounding", () => {
  assert.equal(customerVehiclePreferencesSchema.safeParse({
    minBudget: "10.05",
    maxBudget: "10.04",
    budgetCurrency: "USD",
  }).success, false);

  assert.equal(customerVehiclePreferencesSchema.safeParse({
    minBudget: "10.05",
    maxBudget: "10.05",
    budgetCurrency: "USD",
  }).success, true);
});

test("rejects unsupported enum values, malformed currency and excessive lists", () => {
  assert.equal(customerVehiclePreferencesSchema.safeParse({ transmission: "ANY" }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({ fuelType: "NUCLEAR" }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({ intendedUse: "WHATEVER" }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({ budgetCurrency: "naira" }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({
    preferredMakes: Array.from({ length: 11 }, (_, index) => `Make ${index}`),
  }).success, false);
});

test("rejects invalid labels and budgets with too many decimal places", () => {
  assert.equal(customerVehiclePreferencesSchema.safeParse({ preferredMakes: [""] }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({ preferredBodyTypes: ["SUV<script>"] }).success, false);
  assert.equal(customerVehiclePreferencesSchema.safeParse({
    maxBudget: "250.999",
    budgetCurrency: "NGN",
  }).success, false);
});
