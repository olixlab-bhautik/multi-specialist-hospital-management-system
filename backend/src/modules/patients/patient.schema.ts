import { z } from "zod";

const id = z.coerce.number().int().min(1).max(2147483647);
const date = z.iso.date();
const birthDate = date
  .refine(
    (value) => value >= "0001-01-01" && value <= new Date().toISOString().slice(0, 10),
    "Enter a valid date of birth up to today",
  )
  .transform((value) => new Date(`${value}T00:00:00.000Z`));
const phone = z
  .string()
  .trim()
  .max(40)
  .regex(/^\+?[\d ().-]+$/, "Enter a phone number")
  .transform((value) => (value.startsWith("+") ? "+" : "") + value.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\+?\d{7,15}$/, "Use 7 to 15 digits"))
  .nullable();

export const createPatientSchema = z.strictObject({
  fullName: z.string().trim().min(2).max(150),
  dateOfBirth: birthDate,
  phone: phone.optional(),
});

export const updatePatientSchema = createPatientSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const hospitalScopeParamsSchema = z.object({ hospitalId: id });
export const patientParamsSchema = hospitalScopeParamsSchema.extend({ id });

export const listPatientsQuerySchema = z
  .object({
    page: id.max(1000000).default(1),
    pageSize: id.max(100).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    createdByUserId: id.optional(),
    registeredFrom: date
      .min(10)
      .refine((value) => value >= "0001-01-01")
      .optional(),
    registeredTo: date
      .min(10)
      .refine((value) => value >= "0001-01-01")
      .optional(),
  })
  .refine(
    ({ registeredFrom, registeredTo }) =>
      !registeredFrom || !registeredTo || registeredFrom <= registeredTo,
    { path: ["registeredTo"], message: "End date must be on or after the start date" },
  );

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type ListPatientsQuery = z.infer<typeof listPatientsQuerySchema>;
