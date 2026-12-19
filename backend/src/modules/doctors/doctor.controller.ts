import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import {
  createDoctorSchema,
  doctorParamsSchema,
  hospitalScopeParamsSchema,
  listDoctorsQuerySchema,
  setDoctorDepartmentsSchema,
  updateDoctorSchema,
} from "./doctor.schema.js";
import * as doctorService from "./doctor.service.js";

export async function listDoctors(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listDoctorsQuerySchema.parse(req.query);
  res.json(await doctorService.listDoctors(hospitalId, query));
}

export async function getDoctor(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = doctorParamsSchema.parse(req.params);
  res.json(await doctorService.getDoctor(hospitalId, id));
}

export async function createDoctor(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const input = createDoctorSchema.parse(req.body);
  res.status(201).json(await doctorService.createDoctor(hospitalId, input, authUserId(req)));
}

export async function updateDoctor(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = doctorParamsSchema.parse(req.params);
  const input = updateDoctorSchema.parse(req.body);
  res.json(await doctorService.updateDoctor(hospitalId, id, input, authUserId(req)));
}

export async function setDoctorDepartments(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = doctorParamsSchema.parse(req.params);
  const input = setDoctorDepartmentsSchema.parse(req.body);
  res.json(await doctorService.setDoctorDepartments(hospitalId, id, input, authUserId(req)));
}

export async function deactivateDoctor(req: Request, res: Response): Promise<void> {
  const { hospitalId, id } = doctorParamsSchema.parse(req.params);
  res.json(await doctorService.deactivateDoctor(hospitalId, id, authUserId(req)));
}
