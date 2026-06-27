import { z } from "zod";

const dateField = z.coerce.date();

export const loginSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});

export const bookingSchema = z
  .object({
    guestName: z.string().min(2).max(120),
    phone: z.string().min(7).max(24),
    email: z.string().email().optional().or(z.literal("")),
    nationality: z.string().min(2).max(80),
    category: z.enum(["INDIAN", "FOREIGN"]),
    checkIn: dateField,
    checkOut: dateField,
    adults: z.coerce.number().int().min(1).max(12),
    children: z.coerce.number().int().min(0).max(12).default(0),
    roomId: z.string().uuid(),
    channelId: z.string().uuid(),
    rateMinor: z.coerce.number().int().positive(),
    depositMinor: z.coerce.number().int().min(0).default(0),
    status: z.enum(["TENTATIVE", "CONFIRMED"]).default("CONFIRMED"),
    notes: z.string().max(1_000).optional(),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((value, ctx) => {
    if (value.checkOut <= value.checkIn) {
      ctx.addIssue({ code: "custom", path: ["checkOut"], message: "Check-out must be after check-in." });
    }
  });

export const paymentSchema = z.object({
  reservationId: z.string().uuid(),
  invoiceId: z.string().uuid().optional().or(z.literal("")),
  amountMinor: z.coerce.number().int().positive(),
  method: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CREDIT_CARD", "DEBIT_CARD", "OTA_COLLECTED", "OTHER"]),
  reference: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().uuid(),
});

export const expenseSchema = z.object({
  date: dateField,
  categoryId: z.string().uuid(),
  vendorId: z.string().uuid().optional().or(z.literal("")),
  description: z.string().min(3).max(240),
  amountBeforeTaxMinor: z.coerce.number().int().positive(),
  taxMinor: z.coerce.number().int().min(0).default(0),
  paymentMethod: z.string().min(2).max(60),
  recurring: z.coerce.boolean().default(false),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().uuid(),
});

export const invoiceLineSchema = z.object({
  category: z.enum(["ACCOMMODATION", "FOOD", "SCOOTY_RENT", "OTHER"]),
  description: z.string().min(2).max(240),
  quantityMilli: z.coerce.number().int().min(1).max(1_000_000),
  unit: z.string().min(1).max(30),
  unitPriceMinor: z.coerce.number().int().min(0).max(100_000_000),
  taxRateBps: z.coerce.number().int().min(0).max(10_000),
});

export const invoiceCreateSchema = z.object({
  reservationId: z.string().uuid(),
  roomId: z.string().uuid(),
  guestId: z.string().uuid(),
  addOns: z.array(z.object({
    description: z.string().min(2).max(240),
    amountMinor: z.coerce.number().int().min(0).max(100_000_000),
    taxable: z.boolean().default(false),
  })).max(50).default([]),
});

export const invoiceUpdateSchema = z.object({
  discountType: z.enum(["FIXED", "PERCENT"]),
  discountValue: z.coerce.number().int().min(0).max(100_000_000),
  notes: z.string().max(1_000).optional().or(z.literal("")),
  lines: z.array(invoiceLineSchema).min(1).max(100),
}).superRefine((value, ctx) => {
  if (value.discountType === "PERCENT" && value.discountValue > 10_000) {
    ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Discount cannot exceed 100%." });
  }
});

export const catalogItemSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.enum(["FOOD", "SCOOTY_RENT", "OTHER"]),
  unit: z.string().min(1).max(30).default("item"),
  priceMinor: z.coerce.number().int().min(0).max(100_000_000),
  taxRateBps: z.coerce.number().int().min(0).max(10_000),
  active: z.boolean().default(true),
});
