import { z } from "zod";

const id = z.coerce.number().int().positive();
const fullName = z.string().trim().min(2).max(150);
const employeeCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, "Use 2-20 letters, digits or hyphens");
const designation = z.string().trim().min(2).max(100);
// A calendar date (YYYY-MM-DD), stored in a DATE column. Midnight UTC keeps the day from shifting.
const joinedOn = z.iso.date().transform((value) => new Date(`${value}T00:00:00Z`));
// `null` means "no department" (and lets PATCH remove one).
const departmentId = z.number().int().positive().nullable();
const email = z.string().trim().toLowerCase().pipe(z.email());
// bcrypt only reads the first 72 bytes, so longer passwords would be silently cut.
const password = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Must be at most 72 bytes");
const roleIds = z
  .array(z.number().int().positive())
  .max(50)
  .transform((ids) => [...new Set(ids)]);

export const createStaffSchema = z
  .object({
    fullName,
    employeeCode: employeeCode.optional(),
    designation,
    joinedOn,
    departmentId: departmentId.optional(),
    login: z.object({ email, password }).optional(),
    roleIds: roleIds.default([]),
  })
  .refine((data) => data.roleIds.length === 0 || data.login !== undefined, {
    message: "Roles can only be given to staff with a login",
    path: ["roleIds"],
  });

export const updateStaffSchema = z
  .strictObject({
    fullName: fullName.optional(),
    employeeCode: employeeCode.optional(),
    designation: designation.optional(),
    joinedOn: joinedOn.optional(),
    departmentId: departmentId.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const setStaffRolesSchema = z.object({
  roleIds,
});

export const hospitalScopeParamsSchema = z.object({
  hospitalId: id,
});

export const staffParamsSchema = hospitalScopeParamsSchema.extend({
  id,
});

export const listStaffQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  departmentId: id.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type SetStaffRolesInput = z.infer<typeof setStaffRolesSchema>;
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
