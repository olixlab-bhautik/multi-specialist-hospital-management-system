import { Router } from "express";
import * as departmentController from "./department.controller.js";

export const departmentRoutes: Router = Router({ mergeParams: true });

departmentRoutes.get("/", departmentController.listDepartments);
departmentRoutes.post("/", departmentController.createDepartment);
departmentRoutes.get("/:id", departmentController.getDepartment);
departmentRoutes.patch("/:id", departmentController.updateDepartment);
departmentRoutes.delete("/:id", departmentController.deactivateDepartment);
