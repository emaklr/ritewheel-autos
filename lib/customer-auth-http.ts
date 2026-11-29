import { NextResponse } from "next/server";

export const CUSTOMER_AUTH_MAX_BODY_BYTES = 4_096;

export function customerAuthJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export function customerAuthClientIp(request: Request): string {
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
    || "unknown";
}

/** Reads JSON with a streaming byte ceiling, including chunked requests without Content-Length. */
export async function readCustomerAuthJson(
  request: Request,
): Promise<
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413 | 415; message: string }
> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return { ok: false, status: 415, message: "A JSON request body is required." };
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const length = Number(lengthHeader);
    if (!Number.isSafeInteger(length) || length < 0 || length > CUSTOMER_AUTH_MAX_BODY_BYTES) {
      return { ok: false, status: 413, message: "The request is too large." };
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const reader = request.body?.getReader();

  try {
    if (reader) {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        totalBytes += value.byteLength;
        if (totalBytes > CUSTOMER_AUTH_MAX_BODY_BYTES) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, message: "The request is too large." };
        }
        chunks.push(Buffer.from(value));
      }
    }
  } catch {
    return { ok: false, status: 400, message: "A valid JSON request body is required." };
  }

  let raw: string;
  try {
    raw = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return { ok: false, status: 400, message: "A valid JSON request body is required." };
  }

  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, status: 400, message: "A valid JSON request body is required." };
  }
}
