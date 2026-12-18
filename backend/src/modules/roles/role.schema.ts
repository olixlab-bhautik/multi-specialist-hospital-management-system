import { z } from "zod";
import { PERMISSIONS } from "./role.defaults.js";

const id = z.coerce.number().int().positive();
const name = z.string().trim().min(2).max(100);
const description = z.string().trim().max(500).nullable();

// Only keys from the code catalogue are accepted; duplicates are removed.
const permissionKeys = z
  .array(z.enum(PERMISSIONS.map((permission) => permission.key)))
  .max(PERMISSIONS.length * 2)
  .transform((keys) => [...new Set(keys)]);

export const createRoleSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,49}$/, "Use 2-50 lowercase letters, digits or _, starting with a letter"),
  name,
  description: description.optional(),
  permissions: permissionKeys.default([]),
});

// `key` is the role's permanent identifier and `isSystem` is set by the server, so neither is editable.
export const updateRoleSchema = z
  .strictObject({
    name: name.optional(),
    description: description.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const setRolePermissionsSchema = z.object({
  permissions: permissionKeys,
});

export const hospitalScopeParamsSchema = z.object({
  hospitalId: id,
});

export const roleParamsSchema = hospitalScopeParamsSchema.extend({
  id,
});

export const listRolesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type SetRolePermissionsInput = z.infer<typeof setRolePermissionsSchema>;
export type ListRolesQuery = z.infer<typeof listRolesQuerySchema>;
