import { z } from "zod";

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const name = z.string().trim().min(2).max(150);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, "Use 2-20 letters, digits or hyphens");
const timezone = z
  .string()
  .trim()
  .refine(isValidTimeZone, "Must be an IANA time zone, e.g. Asia/Kolkata");
// `.nullable()` lets PATCH clear a field by sending null.
const phone = z.string().trim().min(5).max(20).nullable();
const email = z.string().trim().toLowerCase().pipe(z.email()).nullable();
const address = z.string().trim().max(500).nullable();

export const createHospitalSchema = z.object({
  name,
  code,
  timezone,
  phone: phone.optional(),
  email: email.optional(),
  address: address.optional(),
});

export const updateHospitalSchema = createHospitalSchema
  .partial()
  .extend({ active: z.boolean().optional() })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const hospitalIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listHospitalsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  // Query strings are text, so "false" must be mapped by hand (z.coerce.boolean would make it true).
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateHospitalInput = z.infer<typeof createHospitalSchema>;
export type UpdateHospitalInput = z.infer<typeof updateHospitalSchema>;
export type ListHospitalsQuery = z.infer<typeof listHospitalsQuerySchema>;
