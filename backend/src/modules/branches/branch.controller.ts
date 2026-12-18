import type { Request, Response } from "express";
import {
  branchParamsSchema,
  createBranchSchema,
  hospitalScopeParamsSchema,
  listBranchesQuerySchema,
  updateBranchSchema,
} from "./branch.schema.js";
import * as branchService from "./branch.service.js";

export async function listBranches(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listBranchesQuerySchema.parse(req.query);
  res.json(await branchService.listBranches(hospitalId, query));
}

export async function getBranch(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = branchParamsSchema.parse(req.params);
  res.json(await branchService.getBranch(hospitalId, id));
}

export async function createBranch(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createBranchSchema.parse(req.body);
  res.status(201).json(await branchService.createBranch(hospitalId, input));
}

export async function updateBranch(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = branchParamsSchema.parse(req.params);
  const input = updateBranchSchema.parse(req.body);
  res.json(await branchService.updateBranch(hospitalId, id, input));
}

export async function deactivateBranch(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = branchParamsSchema.parse(req.params);
  res.json(await branchService.deactivateBranch(hospitalId, id));
}
