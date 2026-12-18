import type { Request, Response } from "express";
import {
  createDepartmentSchema,
  departmentParamsSchema,
  hospitalScopeParamsSchema,
  listDepartmentsQuerySchema,
  updateDepartmentSchema,
} from "./department.schema.js";
import * as departmentService from "./department.service.js";

export async function listDepartments(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listDepartmentsQuerySchema.parse(req.query);
  res.json(await departmentService.listDepartments(hospitalId, query));
}

export async function getDepartment(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = departmentParamsSchema.parse(req.params);
  res.json(await departmentService.getDepartment(hospitalId, id));
}

export async function createDepartment(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createDepartmentSchema.parse(req.body);
  res.status(201).json(await departmentService.createDepartment(hospitalId, input));
}

export async function updateDepartment(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = departmentParamsSchema.parse(req.params);
  const input = updateDepartmentSchema.parse(req.body);
  res.json(await departmentService.updateDepartment(hospitalId, id, input));
}

export async function deactivateDepartment(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = departmentParamsSchema.parse(req.params);
  res.json(await departmentService.deactivateDepartment(hospitalId, id));
}
