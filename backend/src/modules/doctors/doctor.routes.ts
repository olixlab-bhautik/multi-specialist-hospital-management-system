import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as doctorController from "./doctor.controller.js";

export const doctorRoutes: Router = Router({ mergeParams: true });

const canRead = requirePermission("doctors:read");
const canWrite = requirePermission("doctors:write");

doctorRoutes.get("/", canRead, doctorController.listDoctors);
doctorRoutes.post("/", canWrite, doctorController.createDoctor);
doctorRoutes.get("/:id", canRead, doctorController.getDoctor);
doctorRoutes.patch("/:id", canWrite, doctorController.updateDoctor);
doctorRoutes.put("/:id/departments", canWrite, doctorController.setDoctorDepartments);
doctorRoutes.delete("/:id", canWrite, doctorController.deactivateDoctor);
