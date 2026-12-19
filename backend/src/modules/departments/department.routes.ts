import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as departmentController from "./department.controller.js";

export const departmentRoutes: Router = Router({ mergeParams: true });

const canRead = requirePermission("departments:read");
const canWrite = requirePermission("departments:write");

departmentRoutes.get("/", canRead, departmentController.listDepartments);
departmentRoutes.post("/", canWrite, departmentController.createDepartment);
departmentRoutes.get("/:id", canRead, departmentController.getDepartment);
departmentRoutes.patch("/:id", canWrite, departmentController.updateDepartment);
departmentRoutes.delete("/:id", canWrite, departmentController.deactivateDepartment);
