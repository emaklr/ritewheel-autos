import assert from "node:assert/strict";
import test from "node:test";
import { chooseReusableCustomerCandidate, type CustomerRegistrationMatch } from "./customer-registration-core";

const candidate: CustomerRegistrationMatch = {
  id: "customer-1",
  name: "Seun Abeeb",
  phone: "+234 801-234-5678",
  account: null,
};

test("reuses one unclaimed CRM Customer when email, name and available phone details agree", () => {
  assert.equal(
    chooseReusableCustomerCandidate([candidate], {
      name: "  seun   abeeb ",
      phone: "+234 801-234-5678",
    })?.id,
    candidate.id,
  );
});

test("does not reuse ambiguous, already-account-linked or conflicting CRM records", () => {
  assert.equal(chooseReusableCustomerCandidate([candidate, { ...candidate, id: "customer-2" }], { name: candidate.name }), null);
  assert.equal(chooseReusableCustomerCandidate([{ ...candidate, account: { id: "account-1" } }], { name: candidate.name }), null);
  assert.equal(chooseReusableCustomerCandidate([candidate], { name: "Another Person" }), null);
  assert.equal(chooseReusableCustomerCandidate([candidate], { name: candidate.name, phone: "08099999999" }), null);
});

test("does not assume a missing phone is a mismatch or rewrite country codes", () => {
  assert.equal(chooseReusableCustomerCandidate([candidate], { name: candidate.name })?.id, candidate.id);
  assert.equal(
    chooseReusableCustomerCandidate([candidate], { name: candidate.name, phone: "08012345678" }),
    null,
  );
});
