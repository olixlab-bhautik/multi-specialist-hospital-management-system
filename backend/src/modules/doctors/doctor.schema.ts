import { z } from "zod";

const id = z.coerce.number().int().positive();
const registrationNumber = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9/-]{3,40}$/, "Use 3-40 letters, digits, / or -");
const specialization = z.string().trim().min(2).max(100);
const qualification = z.string().trim().max(200).nullable();
// Money travels as a string ("500.00") so it never passes through a binary floating-point number.
const consultationFee = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, "Use an amount like 500 or 499.50");

export const createDoctorSchema = z.object({
  employeeId: z.number().int().positive(),
  registrationNumber,
  specialization,
  qualification: qualification.optional(),
  consultationFee,
});

// `employeeId` is not editable: a doctor profile always belongs to the same staff member.
export const updateDoctorSchema = z
  .strictObject({
    registrationNumber: registrationNumber.optional(),
    specialization: specialization.optional(),
    qualification: qualification.optional(),
    consultationFee: consultationFee.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const setDoctorDepartmentsSchema = z
  .object({
    departmentIds: z
      .array(z.number().int().positive())
      .max(20)
      .transform((ids) => [...new Set(ids)]),
    primaryDepartmentId: z.number().int().positive().optional(),
  })
  .refine(
    (data) =>
      data.departmentIds.length === 0
        ? data.primaryDepartmentId === undefined
        : data.primaryDepartmentId !== undefined && data.departmentIds.includes(data.primaryDepartmentId),
    {
      message: "primaryDepartmentId must be one of departmentIds (and is not allowed when the list is empty)",
      path: ["primaryDepartmentId"],
    },
  );

export const hospitalScopeParamsSchema = z.object({
  hospitalId: id,
});

export const doctorParamsSchema = hospitalScopeParamsSchema.extend({
  id,
});

export const listDoctorsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  departmentId: id.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type SetDoctorDepartmentsInput = z.infer<typeof setDoctorDepartmentsSchema>;
export type ListDoctorsQuery = z.infer<typeof listDoctorsQuerySchema>;
