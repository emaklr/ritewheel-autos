import { z } from "zod";

export const CUSTOMER_PREFERENCE_LIST_LIMIT = 10;

const preferenceLabelSchema = z.string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} .&+'()/-]*$/u)
  .transform((value) => value.replace(/\s+/g, " "));

const budgetAmountSchema = z.string()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/);

export const customerVehiclePreferencesSchema = z.object({
  preferredMakes: z.array(preferenceLabelSchema).max(CUSTOMER_PREFERENCE_LIST_LIMIT).default([]),
  preferredBodyTypes: z.array(preferenceLabelSchema).max(CUSTOMER_PREFERENCE_LIST_LIMIT).default([]),
  minBudget: budgetAmountSchema.nullable().default(null),
  maxBudget: budgetAmountSchema.nullable().default(null),
  budgetCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().default(null),
  transmission: z.enum(["AUTOMATIC", "MANUAL", "CVT", "DCT"]).nullable().default(null),
  fuelType: z.enum(["PETROL", "DIESEL", "HYBRID", "PLUG_IN_HYBRID", "ELECTRIC", "CNG", "LPG"]).nullable().default(null),
  intendedUse: z.enum(["EVERYDAY", "FAMILY", "BUSINESS", "OFF_ROAD", "LUXURY", "PERFORMANCE", "COMMERCIAL", "OTHER"]).nullable().default(null),
}).strict().superRefine((value, context) => {
  const hasBudget = value.minBudget !== null || value.maxBudget !== null;

  if (hasBudget !== (value.budgetCurrency !== null)) {
    context.addIssue({
      code: "custom",
      path: ["budgetCurrency"],
      message: "Choose a currency whenever a minimum or maximum budget is set.",
    });
  }

  if (
    value.minBudget !== null &&
    value.maxBudget !== null &&
    toMinorUnits(value.minBudget) > toMinorUnits(value.maxBudget)
  ) {
    context.addIssue({
      code: "custom",
      path: ["maxBudget"],
      message: "Maximum budget must be greater than or equal to minimum budget.",
    });
  }
});

export type CustomerVehiclePreferencesInput = z.infer<typeof customerVehiclePreferencesSchema>;

export const EMPTY_CUSTOMER_VEHICLE_PREFERENCES: CustomerVehiclePreferencesInput = {
  preferredMakes: [],
  preferredBodyTypes: [],
  minBudget: null,
  maxBudget: null,
  budgetCurrency: null,
  transmission: null,
  fuelType: null,
  intendedUse: null,
};

function toMinorUnits(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/** Preserve the first spelling while removing case-insensitive duplicates. */
function uniquePreferenceLabels(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = value.trim().replace(/\s+/g, " ");
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }

  return result;
}

export function normalizeCustomerVehiclePreferences(
  value: CustomerVehiclePreferencesInput,
): CustomerVehiclePreferencesInput {
  return {
    ...value,
    preferredMakes: uniquePreferenceLabels(value.preferredMakes),
    preferredBodyTypes: uniquePreferenceLabels(value.preferredBodyTypes),
  };
}
