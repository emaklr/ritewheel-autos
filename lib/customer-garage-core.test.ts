import assert from "node:assert/strict";
import test from "node:test";
import {
  canSaveCustomerGarageVehicle,
  getCustomerGaragePublicStatus,
  isValidCustomerGarageSlug,
} from "./customer-garage-core";

const publishedAt = new Date("2026-11-29T12:00:00.000Z");

test("accepts only normalized catalogue slugs", () => {
  assert.equal(isValidCustomerGarageSlug("mercedes-gle-450"), true);
  assert.equal(isValidCustomerGarageSlug("bmw-x6"), true);
  assert.equal(isValidCustomerGarageSlug("ab"), false);
  assert.equal(isValidCustomerGarageSlug("BMW X6"), false);
  assert.equal(isValidCustomerGarageSlug("../admin"), false);
  assert.equal(isValidCustomerGarageSlug("a".repeat(101)), false);
});

test("only published available, reserved or sold vehicles can be newly saved", () => {
  for (const status of ["AVAILABLE", "RESERVED", "SOLD"] as const) {
    assert.equal(canSaveCustomerGarageVehicle({ publishedAt, status }), true);
  }
  for (const status of ["DRAFT", "ARCHIVED"] as const) {
    assert.equal(canSaveCustomerGarageVehicle({ publishedAt, status }), false);
  }
  assert.equal(canSaveCustomerGarageVehicle({ publishedAt: null, status: "AVAILABLE" }), false);
});

test("retains customer-safe availability status for saved items after inventory changes", () => {
  assert.equal(getCustomerGaragePublicStatus({ publishedAt, status: "AVAILABLE" }), "AVAILABLE");
  assert.equal(getCustomerGaragePublicStatus({ publishedAt, status: "RESERVED" }), "RESERVED");
  assert.equal(getCustomerGaragePublicStatus({ publishedAt, status: "SOLD" }), "SOLD");
  assert.equal(getCustomerGaragePublicStatus({ publishedAt, status: "ARCHIVED" }), "UNAVAILABLE");
  assert.equal(getCustomerGaragePublicStatus({ publishedAt: null, status: "DRAFT" }), "UNAVAILABLE");
});
