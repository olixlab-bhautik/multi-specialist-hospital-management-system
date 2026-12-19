import { Router } from "express";
import * as staffController from "./staff.controller.js";

export const staffRoutes: Router = Router({ mergeParams: true });

staffRoutes.get("/", staffController.listStaff);
staffRoutes.post("/", staffController.createStaff);
staffRoutes.get("/:id", staffController.getStaff);
staffRoutes.patch("/:id", staffController.updateStaff);
staffRoutes.put("/:id/roles", staffController.setStaffRoles);
staffRoutes.delete("/:id", staffController.deactivateStaff);
