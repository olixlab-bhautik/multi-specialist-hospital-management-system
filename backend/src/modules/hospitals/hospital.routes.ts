import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as hospitalController from "./hospital.controller.js";

export const hospitalRoutes: Router = Router();

// The hospital id is the `:id` parameter here, not `:hospitalId`.
const canRead = requirePermission("hospital:read", "id");
const canWrite = requirePermission("hospital:write", "id");

// List and create need only a login: the list is limited to the caller's hospitals,
// and the creator becomes the new hospital's admin.
hospitalRoutes.get("/", hospitalController.listHospitals);
hospitalRoutes.post("/", hospitalController.createHospital);
hospitalRoutes.get("/:id", canRead, hospitalController.getHospital);
hospitalRoutes.patch("/:id", canWrite, hospitalController.updateHospital);
hospitalRoutes.delete("/:id", canWrite, hospitalController.deactivateHospital);
