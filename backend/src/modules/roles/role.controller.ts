import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import {
  createRoleSchema,
  hospitalScopeParamsSchema,
  listRolesQuerySchema,
  roleParamsSchema,
  setRolePermissionsSchema,
  updateRoleSchema,
} from "./role.schema.js";
import * as roleService from "./role.service.js";

export function listPermissions(_req: Request, res: Response): void {
  res.json({ data: roleService.listPermissions() });
}

export async function listRoles(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listRolesQuerySchema.parse(req.query);
  res.json(await roleService.listRoles(hospitalId, query));
}

export async function getRole(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = roleParamsSchema.parse(req.params);
  res.json(await roleService.getRole(hospitalId, id));
}

export async function createRole(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createRoleSchema.parse(req.body);
  res.status(201).json(await roleService.createRole(hospitalId, input, authUserId(req)));
}

export async function updateRole(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = roleParamsSchema.parse(req.params);
  const input = updateRoleSchema.parse(req.body);
  res.json(await roleService.updateRole(hospitalId, id, input, authUserId(req)));
}

export async function setRolePermissions(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = roleParamsSchema.parse(req.params);
  const input = setRolePermissionsSchema.parse(req.body);
  res.json(await roleService.setRolePermissions(hospitalId, id, input, authUserId(req)));
}

export async function deactivateRole(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = roleParamsSchema.parse(req.params);
  res.json(await roleService.deactivateRole(hospitalId, id, authUserId(req)));
}
