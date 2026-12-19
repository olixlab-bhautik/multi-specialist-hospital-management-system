import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as roleController from "./role.controller.js";

// Global: the permission catalogue is the same for every hospital (needs only a login).
export const permissionRoutes: Router = Router();

permissionRoutes.get("/", roleController.listPermissions);

// Hospital-scoped: mounted at /hospitals/:hospitalId/roles.
export const roleRoutes: Router = Router({ mergeParams: true });

const canRead = requirePermission("roles:read");
const canWrite = requirePermission("roles:write");

roleRoutes.get("/", canRead, roleController.listRoles);
roleRoutes.post("/", canWrite, roleController.createRole);
roleRoutes.get("/:id", canRead, roleController.getRole);
roleRoutes.patch("/:id", canWrite, roleController.updateRole);
roleRoutes.put("/:id/permissions", canWrite, roleController.setRolePermissions);
roleRoutes.delete("/:id", canWrite, roleController.deactivateRole);
