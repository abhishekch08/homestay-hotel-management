ALTER TABLE "InvoiceLineItem" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'OTHER';

CREATE TABLE "ChargeCatalogItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "propertyId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'FOOD',
  "unit" TEXT NOT NULL DEFAULT 'item',
  "priceMinor" INTEGER NOT NULL,
  "taxRateBps" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ChargeCatalogItem_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ChargeCatalogItem_propertyId_name_key" ON "ChargeCatalogItem"("propertyId", "name");
CREATE INDEX "ChargeCatalogItem_propertyId_active_category_name_idx" ON "ChargeCatalogItem"("propertyId", "active", "category", "name");
