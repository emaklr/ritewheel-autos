CREATE TABLE "CustomerComparisonVehicle" (
  "id" TEXT NOT NULL,
  "customerAccountId" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerComparisonVehicle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerComparisonVehicle_position_check" CHECK ("position" >= 0 AND "position" <= 2)
);
CREATE UNIQUE INDEX "CustomerComparisonVehicle_account_vehicle_key"
ON "CustomerComparisonVehicle"("customerAccountId", "vehicleId");
CREATE UNIQUE INDEX "CustomerComparisonVehicle_account_position_key"
ON "CustomerComparisonVehicle"("customerAccountId", "position");
CREATE INDEX "CustomerComparisonVehicle_vehicleId_idx"
ON "CustomerComparisonVehicle"("vehicleId");
ALTER TABLE "CustomerComparisonVehicle"
ADD CONSTRAINT "CustomerComparisonVehicle_customerAccountId_fkey"
FOREIGN KEY ("customerAccountId") REFERENCES "CustomerAccount"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerComparisonVehicle"
ADD CONSTRAINT "CustomerComparisonVehicle_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
