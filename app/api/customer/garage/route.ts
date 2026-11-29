import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { isAllowedCustomerAuthMutation } from "@/lib/customer-auth-origin";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import {
  customerAuthClientIp,
  customerAuthJson,
  readCustomerAuthJson,
} from "@/lib/customer-auth-http";
import {
  canSaveCustomerGarageVehicle,
  getCustomerGaragePublicStatus,
  isValidCustomerGarageSlug,
  type CustomerGarageInventoryStatus,
} from "@/lib/customer-garage-core";
import { getPrismaClient } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const garageQuerySchema = z.object({
  slug: z.string().max(100).optional(),
  cursor: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
}).strict();

const saveSchema = z.object({
  slug: z.string().trim().max(100),
}).strict();

const RATE_WINDOW_MS = 15 * 60 * 1000;

async function checkGarageWriteLimit(request: Request, customerAccountId: string) {
  const [ipLimit, accountLimit] = await Promise.all([
    checkRateLimit(
      `customer-garage:ip:${customerAuthClientIp(request)}`,
      100,
      RATE_WINDOW_MS,
    ),
    checkRateLimit(
      `customer-garage:account:${customerAccountId}`,
      100,
      RATE_WINDOW_MS,
    ),
  ]);

  if (ipLimit.unavailable || accountLimit.unavailable) {
    return customerAuthJson(
      { error: "Request protection is temporarily unavailable. Please try again shortly." },
      503,
      { "Retry-After": "30" },
    );
  }

  const blocked = [ipLimit, accountLimit].find((result) => !result.allowed);
  if (blocked) {
    return customerAuthJson(
      { error: "Too many Garage changes. Please wait before trying again." },
      429,
      { "Retry-After": String(blocked.retryAfterSeconds) },
    );
  }

  return null;
}

function customerGarageItem(row: {
  id: string;
  createdAt: Date;
  vehicle: {
    id: string;
    slug: string;
    make: string;
    model: string;
    trim: string | null;
    year: number;
    bodyType: string;
    description: string;
    price: { toNumber(): number } | null;
    currency: string;
    condition: string;
    mileage: number | null;
    transmission: string | null;
    fuelType: string | null;
    engine: string | null;
    seats: number | null;
    status: CustomerGarageInventoryStatus;
    featured: boolean;
    isDemo: boolean;
    publishedAt: Date | null;
    images: { url: string; altText: string | null }[];
  };
}) {
  const primaryImage = row.vehicle.images[0];

  return {
    id: row.id,
    savedAt: row.createdAt.toISOString(),
    vehicle: {
      id: row.vehicle.id,
      slug: row.vehicle.slug,
      make: row.vehicle.make,
      model: row.vehicle.model,
      trim: row.vehicle.trim,
      year: row.vehicle.year,
      bodyType: row.vehicle.bodyType,
      description: row.vehicle.description,
      price: row.vehicle.price?.toNumber() ?? null,
      currency: row.vehicle.currency,
      condition: row.vehicle.condition,
      mileage: row.vehicle.mileage,
      transmission: row.vehicle.transmission,
      fuelType: row.vehicle.fuelType,
      engine: row.vehicle.engine,
      seats: row.vehicle.seats,
      status: row.vehicle.status,
      publicStatus: getCustomerGaragePublicStatus({
        publishedAt: row.vehicle.publishedAt,
        status: row.vehicle.status,
      }),
      isPublished: row.vehicle.publishedAt !== null,
      featured: row.vehicle.featured,
      isDemo: row.vehicle.isDemo,
      image: primaryImage?.url ?? "/images/vehicle-placeholder.svg",
      imageAlt: primaryImage?.altText ?? `${row.vehicle.make} ${row.vehicle.model}`,
      images: row.vehicle.images.map((image) => ({
        url: image.url,
        altText: image.altText ?? `${row.vehicle.make} ${row.vehicle.model}`,
      })),
    },
  };
}

function unavailableResponse() {
  return customerAuthJson(
    { error: "Customer accounts are temporarily unavailable." },
    503,
    { "Retry-After": "60" },
  );
}

async function requireGarageAccount() {
  if (!isCustomerAuthFeatureEnabled()) {
    return { account: null, response: unavailableResponse() };
  }

  const account = await getCurrentCustomer();
  if (!account) {
    return {
      account: null,
      response: customerAuthJson({ error: "Sign in to access your saved Garage." }, 401),
    };
  }

  return { account, response: null };
}

/** Account-backed Garage. Every query is scoped to the authenticated account. */
export async function GET(request: Request) {
  try {
    const { account, response } = await requireGarageAccount();
    if (!account) return response;

    const url = new URL(request.url);
    const parsed = garageQuerySchema.safeParse(
      Object.fromEntries(url.searchParams.entries()),
    );
    if (!parsed.success) {
      return customerAuthJson({ error: "Invalid Garage query parameters." }, 400);
    }

    const prisma = getPrismaClient();

    // Card controls use this small membership lookup so a saved vehicle does
    // not need to appear on the first page of a customer's Garage list.
    if (parsed.data.slug !== undefined) {
      if (!isValidCustomerGarageSlug(parsed.data.slug)) {
        return customerAuthJson({ error: "Invalid vehicle identifier." }, 400);
      }

      const saved = await prisma.savedVehicle.findFirst({
        where: {
          customerAccountId: account.id,
          vehicle: { slug: parsed.data.slug },
        },
        select: { id: true },
      });

      return customerAuthJson({ saved: saved !== null });
    }

    const rows = await prisma.savedVehicle.findMany({
      where: { customerAccountId: account.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(parsed.data.cursor ? {
        cursor: { id: parsed.data.cursor },
        skip: 1,
      } : {}),
      take: parsed.data.limit + 1,
      select: {
        id: true,
        createdAt: true,
        vehicle: {
          select: {
            id: true,
            slug: true,
            make: true,
            model: true,
            trim: true,
            year: true,
            bodyType: true,
            description: true,
            price: true,
            currency: true,
            condition: true,
            mileage: true,
            transmission: true,
            fuelType: true,
            engine: true,
            seats: true,
            status: true,
            featured: true,
            isDemo: true,
            publishedAt: true,
            images: {
              orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
              take: 1,
              select: { url: true, altText: true },
            },
          },
        },
      },
    });

    const hasMore = rows.length > parsed.data.limit;
    const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
    return customerAuthJson({
      items: page.map(customerGarageItem),
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    });
  } catch {
    console.error("Customer Garage could not be loaded.");
    return customerAuthJson(
      { error: "Your Garage is temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}

/** Save a published inventory vehicle to the current customer's account. */
export async function POST(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }

  try {
    const { account, response } = await requireGarageAccount();
    if (!account) return response;

    const limited = await checkGarageWriteLimit(request, account.id);
    if (limited) return limited;

    const body = await readCustomerAuthJson(request);
    if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

    const parsed = saveSchema.safeParse(body.value);
    if (!parsed.success || !isValidCustomerGarageSlug(parsed.data?.slug ?? "")) {
      return customerAuthJson({ error: "A valid vehicle slug is required." }, 400);
    }

    const prisma = getPrismaClient();
    const vehicle = await prisma.vehicle.findFirst({
      where: {
        slug: parsed.data.slug,
        publishedAt: { not: null },
        status: { in: ["AVAILABLE", "RESERVED", "SOLD"] },
      },
      select: { id: true, slug: true, publishedAt: true, status: true },
    });

    if (!vehicle || !canSaveCustomerGarageVehicle({
      publishedAt: vehicle.publishedAt,
      status: vehicle.status,
    })) {
      return customerAuthJson({ error: "This vehicle is not currently available to save." }, 404);
    }

    await prisma.savedVehicle.upsert({
      where: {
        customerAccountId_vehicleId: {
          customerAccountId: account.id,
          vehicleId: vehicle.id,
        },
      },
      create: {
        customerAccountId: account.id,
        vehicleId: vehicle.id,
      },
      update: {},
      select: { id: true },
    });

    return customerAuthJson({ saved: true, slug: vehicle.slug }, 201);
  } catch {
    console.error("Customer Garage save could not be completed.");
    return customerAuthJson(
      { error: "Your vehicle could not be saved. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}

/** Remove a saved vehicle; this never changes the underlying inventory record. */
export async function DELETE(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }

  try {
    const { account, response } = await requireGarageAccount();
    if (!account) return response;

    const limited = await checkGarageWriteLimit(request, account.id);
    if (limited) return limited;

    const url = new URL(request.url);
    const slug = url.searchParams.get("slug");
    if (!slug || !isValidCustomerGarageSlug(slug)) {
      return customerAuthJson({ error: "A valid vehicle slug is required." }, 400);
    }

    const prisma = getPrismaClient();
    const vehicle = await prisma.vehicle.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!vehicle) {
      return customerAuthJson({ error: "This vehicle could not be found." }, 404);
    }

    const result = await prisma.savedVehicle.deleteMany({
      where: {
        customerAccountId: account.id,
        vehicleId: vehicle.id,
      },
    });

    return customerAuthJson({ saved: false, removed: result.count > 0 });
  } catch {
    console.error("Customer Garage removal could not be completed.");
    return customerAuthJson(
      { error: "Your saved vehicle could not be removed. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
