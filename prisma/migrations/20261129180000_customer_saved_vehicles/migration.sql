CREATE TABLE "SavedVehicle" (
  "id" TEXT NOT NULL,
  "customerAccountId" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedVehicle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedVehicle_account_vehicle_key"
ON "SavedVehicle"("customerAccountId", "vehicleId");

CREATE INDEX "SavedVehicle_account_createdAt_idx"
ON "SavedVehicle"("customerAccountId", "createdAt");

CREATE INDEX "SavedVehicle_vehicleId_idx"
ON "SavedVehicle"("vehicleId");

ALTER TABLE "SavedVehicle"
ADD CONSTRAINT "SavedVehicle_customerAccountId_fkey"
FOREIGN KEY ("customerAccountId") REFERENCES "CustomerAccount"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SavedVehicle"
ADD CONSTRAINT "SavedVehicle_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
