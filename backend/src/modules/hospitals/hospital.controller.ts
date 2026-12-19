import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import {
  createHospitalSchema,
  hospitalIdParamsSchema,
  listHospitalsQuerySchema,
  updateHospitalSchema,
} from "./hospital.schema.js";
import * as hospitalService from "./hospital.service.js";

// Express 5 forwards errors thrown in async handlers to errorHandler, so no try/catch is needed.

export async function listHospitals(req: Request, res: Response): Promise<void> {
  const query = listHospitalsQuerySchema.parse(req.query);
  res.json(await hospitalService.listHospitals(authUserId(req), query));
}

export async function getHospital(req: Request, res: Response): Promise<void> {
  const { id } = hospitalIdParamsSchema.parse(req.params);
  res.json(await hospitalService.getHospital(id));
}

export async function createHospital(req: Request, res: Response): Promise<void> {
  const input = createHospitalSchema.parse(req.body);
  res.status(201).json(await hospitalService.createHospital(authUserId(req), input));
}

export async function updateHospital(req: Request, res: Response): Promise<void> {
  const { id } = hospitalIdParamsSchema.parse(req.params);
  const input = updateHospitalSchema.parse(req.body);
  res.json(await hospitalService.updateHospital(id, input));
}

export async function deactivateHospital(req: Request, res: Response): Promise<void> {
  const { id } = hospitalIdParamsSchema.parse(req.params);
  res.json(await hospitalService.deactivateHospital(id));
}
