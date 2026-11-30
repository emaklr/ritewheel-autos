import { z } from "zod";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import { customerAuthClientIp, customerAuthJson, readCustomerAuthJson } from "@/lib/customer-auth-http";
import { canSaveCustomerGarageVehicle } from "@/lib/customer-garage-core";
import { CUSTOMER_COMPARISON_LIMIT, getNextCustomerComparisonPosition, isValidCustomerComparisonSlug } from "@/lib/customer-comparison-core";
import { getPrismaClient } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import type { VehicleSummary } from "@/lib/vehicles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const querySchema = z.object({ slug: z.string().max(100).optional() }).strict();
const saveSchema = z.object({ slug: z.string().trim().max(100) }).strict();
const RATE_WINDOW_MS = 15 * 60 * 1000;

async function checkComparisonWriteLimit(request: Request, accountId: string) {
  const [ipLimit, accountLimit] = await Promise.all([
    checkRateLimit(`customer-comparison:ip:${customerAuthClientIp(request)}`, 60, RATE_WINDOW_MS),
    checkRateLimit(`customer-comparison:account:${accountId}`, 60, RATE_WINDOW_MS),
  ]);
  if (ipLimit.unavailable || accountLimit.unavailable) {
    return customerAuthJson({ error: "Request protection is temporarily unavailable. Please try again shortly." }, 503, { "Retry-After": "30" });
  }
  const blocked = [ipLimit, accountLimit].find((result) => !result.allowed);
  if (blocked) return customerAuthJson({ error: "Too many comparison changes. Please wait before trying again." }, 429, { "Retry-After": String(blocked.retryAfterSeconds) });
  return null;
}

function unavailableResponse() {
  return customerAuthJson({ error: "Customer accounts are temporarily unavailable." }, 503, { "Retry-After": "60" });
}

async function requireComparisonAccount() {
  if (!isCustomerAuthFeatureEnabled()) return { account: null, response: unavailableResponse() };
  const account = await getCurrentCustomer();
  if (!account) return { account: null, response: customerAuthJson({ error: "Sign in to access your saved comparison." }, 401) };
  return { account, response: null };
}

type ComparisonVehicleRow = {
  id: string; slug: string; make: string; model: string; trim: string | null;
  year: number; bodyType: string; condition: string; mileage: number | null;
  transmission: string | null; fuelType: string | null; engine: string | null;
  seats: number | null; price: { toNumber(): number } | null; currency: string;
  status: VehicleSummary["status"]; featured: boolean; isDemo: boolean;
  description: string; images: { url: string; altText: string | null }[];
};

function formatComparisonVehicle(row: ComparisonVehicleRow): VehicleSummary {
  const images = row.images.map((image) => ({ url: image.url, altText: image.altText ?? `${row.make} ${row.model}` }));
  return {
    ...row,
    price: row.price?.toNumber() ?? null,
    image: images[0]?.url ?? "/images/vehicle-placeholder.svg",
    imageAlt: images[0]?.altText ?? `${row.make} ${row.model}`,
    images,
  };
}

function vehicleSelect() {
  return {
    id: true, slug: true, make: true, model: true, trim: true, year: true,
    bodyType: true, condition: true, mileage: true, transmission: true,
    fuelType: true, engine: true, seats: true, price: true, currency: true,
    status: true, featured: true, isDemo: true, description: true,
    images: {
      orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
      take: 1, select: { url: true, altText: true },
    },
  };
}

export async function GET(request: Request) {
  try {
    const { account, response } = await requireComparisonAccount();
    if (!account) return response;
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    if (!parsed.success) return customerAuthJson({ error: "Invalid comparison query parameters." }, 400);
    const prisma = getPrismaClient();

    if (parsed.data.slug !== undefined) {
      if (!isValidCustomerComparisonSlug(parsed.data.slug)) return customerAuthJson({ error: "Invalid vehicle identifier." }, 400);
      const item = await prisma.customerComparisonVehicle.findFirst({
        where: { customerAccountId: account.id, vehicle: { slug: parsed.data.slug } },
        select: { id: true },
      });
      return customerAuthJson({ compared: item !== null });
    }

    const rows = await prisma.customerComparisonVehicle.findMany({
      where: { customerAccountId: account.id },
      orderBy: { position: "asc" },
      take: CUSTOMER_COMPARISON_LIMIT,
      select: { position: true, vehicle: { select: vehicleSelect() } },
    });
    return customerAuthJson({
      items: rows.map((row) => formatComparisonVehicle(row.vehicle as ComparisonVehicleRow)),
      limit: CUSTOMER_COMPARISON_LIMIT,
    });
  } catch {
    console.error("Customer comparison could not be loaded.");
    return customerAuthJson({ error: "Your comparison is temporarily unavailable. Please try again." }, 503, { "Retry-After": "30" });
  }
}

export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  try {
    const { account, response } = await requireComparisonAccount();
    if (!account) return response;
    const limited = await checkComparisonWriteLimit(request, account.id);
    if (limited) return limited;
    const body = await readCustomerAuthJson(request);
    if (!body.ok) return customerAuthJson({ error: body.message }, body.status);
    const parsed = saveSchema.safeParse(body.value);
    if (!parsed.success || !isValidCustomerComparisonSlug(parsed.data?.slug ?? "")) {
      return customerAuthJson({ error: "A valid vehicle slug is required." }, 400);
    }

    const prisma = getPrismaClient();
    const vehicle = await prisma.vehicle.findFirst({
      where: { slug: parsed.data.slug, publishedAt: { not: null }, status: { in: ["AVAILABLE", "RESERVED", "SOLD"] } },
      select: { id: true, publishedAt: true, status: true },
    });
    if (!vehicle || !canSaveCustomerGarageVehicle({ publishedAt: vehicle.publishedAt, status: vehicle.status })) {
      return customerAuthJson({ error: "This vehicle is not currently available to compare." }, 404);
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.customerComparisonVehicle.findUnique({
        where: { customerAccountId_vehicleId: { customerAccountId: account.id, vehicleId: vehicle.id } },
        select: { id: true },
      });
      if (existing) return { added: false };
      const positions = await tx.customerComparisonVehicle.findMany({
        where: { customerAccountId: account.id }, select: { position: true },
      });
      const position = getNextCustomerComparisonPosition(positions.map((item) => item.position));
      if (position === null) throw new Error("COMPARISON_LIMIT_REACHED");
      await tx.customerComparisonVehicle.create({
        data: { customerAccountId: account.id, vehicleId: vehicle.id, position },
        select: { id: true },
      });
      return { added: true };
    }, { isolationLevel: "Serializable" });

    return customerAuthJson({ compared: true, added: outcome.added, limit: CUSTOMER_COMPARISON_LIMIT }, outcome.added ? 201 : 200);
  } catch (error) {
    if (error instanceof Error && error.message === "COMPARISON_LIMIT_REACHED") {
      return customerAuthJson({ error: "Your comparison already has three vehicles. Remove one before adding another." }, 409);
    }
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    if (code === "P2002" || code === "P2034") {
      return customerAuthJson({ error: "Your comparison changed in another request. Refresh it and try again." }, 409);
    }
    console.error("Customer comparison update could not be completed.");
    return customerAuthJson({ error: "Your comparison could not be updated. Please try again." }, 503, { "Retry-After": "30" });
  }
}

export async function DELETE(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  try {
    const { account, response } = await requireComparisonAccount();
    if (!account) return response;
    const limited = await checkComparisonWriteLimit(request, account.id);
    if (limited) return limited;
    const slug = new URL(request.url).searchParams.get("slug");
    if (!slug || !isValidCustomerComparisonSlug(slug)) return customerAuthJson({ error: "A valid vehicle slug is required." }, 400);
    const prisma = getPrismaClient();
    const vehicle = await prisma.vehicle.findUnique({ where: { slug }, select: { id: true } });
    if (!vehicle) return customerAuthJson({ error: "This vehicle could not be found." }, 404);
    const result = await prisma.customerComparisonVehicle.deleteMany({
      where: { customerAccountId: account.id, vehicleId: vehicle.id },
    });
    return customerAuthJson({ compared: false, removed: result.count > 0 });
  } catch {
    console.error("Customer comparison removal could not be completed.");
    return customerAuthJson({ error: "Your comparison could not be updated. Please try again." }, 503, { "Retry-After": "30" });
  }
}
