import { z } from "zod";

const name = z.string().trim().min(2).max(150);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, "Use 2-20 letters, digits or hyphens");
const phone = z.string().trim().min(5).max(20).nullable();
const address = z.string().trim().max(500).nullable();

export const createBranchSchema = z.object({
  name,
  code,
  phone: phone.optional(),
  address: address.optional(),
});

export const updateBranchSchema = createBranchSchema
  .partial()
  .extend({ active: z.boolean().optional() })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const hospitalScopeParamsSchema = z.object({
  hospitalId: z.coerce.number().int().positive(),
});

export const branchParamsSchema = hospitalScopeParamsSchema.extend({
  id: z.coerce.number().int().positive(),
});

export const listBranchesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;
