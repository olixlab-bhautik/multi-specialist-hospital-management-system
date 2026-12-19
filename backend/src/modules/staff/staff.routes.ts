import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as staffController from "./staff.controller.js";

export const staffRoutes: Router = Router({ mergeParams: true });

const canRead = requirePermission("staff:read");
const canWrite = requirePermission("staff:write");

staffRoutes.get("/", canRead, staffController.listStaff);
staffRoutes.post("/", canWrite, staffController.createStaff);
staffRoutes.get("/:id", canRead, staffController.getStaff);
staffRoutes.patch("/:id", canWrite, staffController.updateStaff);
staffRoutes.put("/:id/roles", canWrite, staffController.setStaffRoles);
staffRoutes.delete("/:id", canWrite, staffController.deactivateStaff);
