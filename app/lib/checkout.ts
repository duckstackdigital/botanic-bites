import { z } from "zod";
import { PROVINCES } from "./constants";

const required = (message: string, max = 120) => z.string().trim().min(1, message).max(max);

/** Accepts 082 123 4567 and +27 82 123 4567, and stores 0821234567. */
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, "").replace(/^(\+27|0027)/, "0"))
  .refine((value) => /^0\d{9}$/.test(value), "Enter a 10-digit phone number, like 082 123 4567");

/** For profiles and saved addresses, where a phone number may be left out. */
export const optionalPhone = z.union([z.string().trim().length(0), phone]).default("");

export const contactSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address, like name@example.com")),
  accepts_marketing: z.literal("on").optional().transform(Boolean),
});

const base = contactSchema.extend({
  first_name: required("Enter your first name"),
  last_name: required("Enter your surname"),
  phone,
  shipping_method_id: z.uuid("Choose how you want to get your plants"),
  customer_note: z.string().trim().max(500).default(""),
  expected_total_cents: z.coerce.number().int().min(0),
});

export const addressSchema = z.object({
  line1: required("Enter your street address"),
  line2: z.string().trim().max(120).default(""),
  suburb: required("Enter your suburb"),
  city: required("Enter your town or city"),
  province: z.enum(PROVINCES, "Choose a province"),
  postal_code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Enter the 4-digit postal code"),
});

export type DeliveryAddress = z.infer<typeof addressSchema>;

export const pickupCheckoutSchema = base;
export const deliveryCheckoutSchema = base.extend(addressSchema.shape);
