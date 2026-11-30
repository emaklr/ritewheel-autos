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
  EMPTY_CUSTOMER_VEHICLE_PREFERENCES,
  customerVehiclePreferencesSchema,
  normalizeCustomerVehiclePreferences,
} from "@/lib/customer-vehicle-preferences-core";
import { getPrismaClient } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_WINDOW_MS = 15 * 60 * 1000;

function unavailableResponse() {
  return customerAuthJson(
    { error: "Customer accounts are temporarily unavailable." },
    503,
    { "Retry-After": "60" },
  );
}

async function requirePreferencesAccount() {
  if (!isCustomerAuthFeatureEnabled()) {
    return { account: null, response: unavailableResponse() };
  }

  const account = await getCurrentCustomer();
  if (!account) {
    return {
      account: null,
      response: customerAuthJson({ error: "Sign in to manage your vehicle preferences." }, 401),
    };
  }

  return { account, response: null };
}

async function checkPreferencesWriteLimit(request: Request, accountId: string) {
  const [ipLimit, accountLimit] = await Promise.all([
    checkRateLimit(
      `customer-preferences:ip:${customerAuthClientIp(request)}`,
      30,
      RATE_WINDOW_MS,
    ),
    checkRateLimit(
      `customer-preferences:account:${accountId}`,
      30,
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
      { error: "Too many preference changes. Please wait before trying again." },
      429,
      { "Retry-After": String(blocked.retryAfterSeconds) },
    );
  }

  return null;
}

function serializePreferences(row: {
  preferredMakes: string[];
  preferredBodyTypes: string[];
  minBudget: { toString(): string } | null;
  maxBudget: { toString(): string } | null;
  budgetCurrency: string | null;
  transmission: string | null;
  fuelType: string | null;
  intendedUse: string | null;
  updatedAt: Date;
}) {
  return {
    preferredMakes: row.preferredMakes,
    preferredBodyTypes: row.preferredBodyTypes,
    minBudget: row.minBudget?.toString() ?? null,
    maxBudget: row.maxBudget?.toString() ?? null,
    budgetCurrency: row.budgetCurrency,
    transmission: row.transmission,
    fuelType: row.fuelType,
    intendedUse: row.intendedUse,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Read only the signed-in customer's vehicle preferences; never creates defaults. */
export async function GET() {
  try {
    const { account, response } = await requirePreferencesAccount();
    if (!account) return response;

    const row = await getPrismaClient().customerVehiclePreference.findUnique({
      where: { customerAccountId: account.id },
      select: {
        preferredMakes: true,
        preferredBodyTypes: true,
        minBudget: true,
        maxBudget: true,
        budgetCurrency: true,
        transmission: true,
        fuelType: true,
        intendedUse: true,
        updatedAt: true,
      },
    });

    return customerAuthJson({
      preferences: row
        ? serializePreferences(row)
        : { ...EMPTY_CUSTOMER_VEHICLE_PREFERENCES, updatedAt: null },
    });
  } catch {
    console.error("Customer vehicle preferences could not be loaded.");
    return customerAuthJson(
      { error: "Your vehicle preferences are temporarily unavailable. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}

/** Replace the current customer's preferences. No other account can be addressed by ID. */
export async function PUT(request: Request) {
  if (!isAllowedCustomerAuthMutation(request)) {
    return customerAuthJson({ error: "This request origin is not allowed." }, 403);
  }

  try {
    const { account, response } = await requirePreferencesAccount();
    if (!account) return response;

    const limited = await checkPreferencesWriteLimit(request, account.id);
    if (limited) return limited;

    const body = await readCustomerAuthJson(request);
    if (!body.ok) return customerAuthJson({ error: body.message }, body.status);

    const parsed = customerVehiclePreferencesSchema.safeParse(body.value);
    if (!parsed.success) {
      return customerAuthJson(
        { error: "Review your vehicle preferences and try again.", issues: parsed.error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
        })) },
        400,
      );
    }

    const preferences = normalizeCustomerVehiclePreferences(parsed.data);
    const prisma = getPrismaClient();
    const row = await prisma.customerVehiclePreference.upsert({
      where: { customerAccountId: account.id },
      create: {
        customerAccountId: account.id,
        ...preferences,
      },
      update: preferences,
      select: {
        preferredMakes: true,
        preferredBodyTypes: true,
        minBudget: true,
        maxBudget: true,
        budgetCurrency: true,
        transmission: true,
        fuelType: true,
        intendedUse: true,
        updatedAt: true,
      },
    });

    return customerAuthJson({ preferences: serializePreferences(row) });
  } catch {
    console.error("Customer vehicle preferences could not be saved.");
    return customerAuthJson(
      { error: "Your vehicle preferences could not be saved. Please try again." },
      503,
      { "Retry-After": "30" },
    );
  }
}
