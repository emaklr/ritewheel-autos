CREATE TABLE "CustomerVehiclePreference" (
  "id" TEXT NOT NULL,
  "customerAccountId" TEXT NOT NULL,
  "preferredMakes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "preferredBodyTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "minBudget" DECIMAL(14,2),
  "maxBudget" DECIMAL(14,2),
  "budgetCurrency" VARCHAR(3),
  "transmission" VARCHAR(32),
  "fuelType" VARCHAR(32),
  "intendedUse" VARCHAR(80),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerVehiclePreference_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerVehiclePreference_budget_bounds_check"
    CHECK ("minBudget" IS NULL OR "maxBudget" IS NULL OR "minBudget" <= "maxBudget"),
  CONSTRAINT "CustomerVehiclePreference_budget_currency_check"
    CHECK (
      (("minBudget" IS NULL AND "maxBudget" IS NULL) AND "budgetCurrency" IS NULL)
      OR
      ((("minBudget" IS NOT NULL OR "maxBudget" IS NOT NULL)) AND "budgetCurrency" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "CustomerVehiclePreference_customerAccountId_key"
ON "CustomerVehiclePreference"("customerAccountId");

ALTER TABLE "CustomerVehiclePreference"
ADD CONSTRAINT "CustomerVehiclePreference_customerAccountId_fkey"
FOREIGN KEY ("customerAccountId") REFERENCES "CustomerAccount"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
