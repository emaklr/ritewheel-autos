import assert from "node:assert/strict";
import test from "node:test";
import { CUSTOMER_AUTH_MAX_BODY_BYTES, readCustomerAuthJson } from "./customer-auth-http";

function jsonRequest(body: string, extraHeaders: Record<string, string> = {}) {
  return new Request("https://ritewheel-autos.vercel.app/api/customer/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", ...extraHeaders },
    body,
  });
}

test("reads valid JSON with the expected content type", async () => {
  const result = await readCustomerAuthJson(jsonRequest(JSON.stringify({ email: "a@example.com" })));
  assert.deepEqual(result, { ok: true, value: { email: "a@example.com" } });
});

test("rejects unsupported content types and malformed JSON", async () => {
  const unsupported = await readCustomerAuthJson(new Request("https://example.com", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "{}",
  }));
  assert.deepEqual(unsupported, { ok: false, status: 415, message: "A JSON request body is required." });

  const malformed = await readCustomerAuthJson(jsonRequest("{"));
  assert.deepEqual(malformed, { ok: false, status: 400, message: "A valid JSON request body is required." });
});

test("rejects oversized declared and chunked bodies before parsing them", async () => {
  const declared = await readCustomerAuthJson(jsonRequest("{}", {
    "content-length": String(CUSTOMER_AUTH_MAX_BODY_BYTES + 1),
  }));
  assert.equal(declared.ok, false);
  if (!declared.ok) assert.equal(declared.status, 413);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(CUSTOMER_AUTH_MAX_BODY_BYTES + 1)));
      controller.close();
    },
  });
  const chunked = new Request("https://example.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit);
  const streamed = await readCustomerAuthJson(chunked);
  assert.equal(streamed.ok, false);
  if (!streamed.ok) assert.equal(streamed.status, 413);
});
