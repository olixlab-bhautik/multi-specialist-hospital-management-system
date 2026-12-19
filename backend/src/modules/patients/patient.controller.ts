import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import {
  createPatientSchema,
  hospitalScopeParamsSchema,
  listPatientsQuerySchema,
  patientParamsSchema,
  updatePatientSchema,
} from "./patient.schema.js";
import * as patients from "./patient.service.js";

export async function listPatients(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  res.json(await patients.listPatients(hospitalId, listPatientsQuerySchema.parse(req.query)));
}

export async function listRegistrars(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  res.json({ data: await patients.listRegistrars(hospitalId) });
}

export async function getPatient(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = patientParamsSchema.parse(req.params);
  res.json(await patients.getPatient(hospitalId, id));
}

export async function createPatient(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createPatientSchema.parse(req.body);
  res.status(201).json(await patients.createPatient(hospitalId, input, authUserId(req)));
}

export async function updatePatient(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = patientParamsSchema.parse(req.params);
  const input = updatePatientSchema.parse(req.body);
  res.json(await patients.updatePatient(hospitalId, id, input, authUserId(req)));
}
