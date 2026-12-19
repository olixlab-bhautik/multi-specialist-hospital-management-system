import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import {
  createStaffSchema,
  hospitalScopeParamsSchema,
  listStaffQuerySchema,
  setStaffRolesSchema,
  staffParamsSchema,
  updateStaffSchema,
} from "./staff.schema.js";
import * as staffService from "./staff.service.js";

export async function listStaff(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listStaffQuerySchema.parse(req.query);
  res.json(await staffService.listStaff(hospitalId, query));
}

export async function getStaff(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = staffParamsSchema.parse(req.params);
  res.json(await staffService.getStaff(hospitalId, id));
}

export async function createStaff(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createStaffSchema.parse(req.body);
  res.status(201).json(await staffService.createStaff(hospitalId, input, authUserId(req)));
}

export async function updateStaff(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = staffParamsSchema.parse(req.params);
  const input = updateStaffSchema.parse(req.body);
  res.json(await staffService.updateStaff(hospitalId, id, input, authUserId(req)));
}

export async function setStaffRoles(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = staffParamsSchema.parse(req.params);
  const input = setStaffRolesSchema.parse(req.body);
  res.json(await staffService.setStaffRoles(hospitalId, id, input, authUserId(req)));
}

export async function deactivateStaff(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = staffParamsSchema.parse(req.params);
  res.json(await staffService.deactivateStaff(hospitalId, id, authUserId(req)));
}
