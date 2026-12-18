import { Router } from "express";
import * as roleController from "./role.controller.js";

// Global: the permission catalogue is the same for every hospital.
export const permissionRoutes: Router = Router();

permissionRoutes.get("/", roleController.listPermissions);

// Hospital-scoped: mounted at /hospitals/:hospitalId/roles.
export const roleRoutes: Router = Router({ mergeParams: true });

roleRoutes.get("/", roleController.listRoles);
roleRoutes.post("/", roleController.createRole);
roleRoutes.get("/:id", roleController.getRole);
roleRoutes.patch("/:id", roleController.updateRole);
roleRoutes.put("/:id/permissions", roleController.setRolePermissions);
roleRoutes.delete("/:id", roleController.deactivateRole);
