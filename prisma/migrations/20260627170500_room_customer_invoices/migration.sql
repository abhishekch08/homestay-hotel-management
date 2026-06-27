ALTER TABLE "Invoice" ADD COLUMN "roomId" TEXT REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "Invoice"
SET "roomId" = (
  SELECT "ReservationRoom"."roomId"
  FROM "ReservationRoom"
  WHERE "ReservationRoom"."reservationId" = "Invoice"."reservationId"
  ORDER BY "ReservationRoom"."createdAt" ASC
  LIMIT 1
)
WHERE "roomId" IS NULL;

CREATE INDEX "Invoice_reservationId_roomId_guestId_idx" ON "Invoice"("reservationId", "roomId", "guestId");
