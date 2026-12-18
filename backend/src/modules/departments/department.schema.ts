import { z } from "zod";

const id = z.coerce.number().int().positive();
const name = z.string().trim().min(2).max(150);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, "Use 2-20 letters, digits or hyphens");
const description = z.string().trim().max(1000).nullable();

export const createDepartmentSchema = z.object({
  branchId: z.number().int().positive(),
  name,
  code,
  description: description.optional(),
});

// strictObject rejects unknown keys, so sending `branchId` here fails with 422:
// a department never moves to another branch (staff and doctors point at it).
export const updateDepartmentSchema = z
  .strictObject({
    name: name.optional(),
    code: code.optional(),
    description: description.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const hospitalScopeParamsSchema = z.object({
  hospitalId: id,
});

export const departmentParamsSchema = hospitalScopeParamsSchema.extend({
  id,
});

export const listDepartmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  branchId: id.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type ListDepartmentsQuery = z.infer<typeof listDepartmentsQuerySchema>;
