import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as patients from "./patient.controller.js";

export const patientRoutes: Router = Router({ mergeParams: true });

const canRead = requirePermission("patients:read");
const canWrite = requirePermission("patients:write");

patientRoutes.get("/", canRead, patients.listPatients);
patientRoutes.get("/registrars", canRead, patients.listRegistrars);
patientRoutes.get("/:id", canRead, patients.getPatient);
patientRoutes.post("/", canWrite, patients.createPatient);
patientRoutes.patch("/:id", canWrite, patients.updatePatient);
