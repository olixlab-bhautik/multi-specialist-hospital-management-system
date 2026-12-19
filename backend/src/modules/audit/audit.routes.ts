import { Router } from "express";
import { requirePermission } from "../../middleware/auth.js";
import * as auditController from "./audit.controller.js";

// Read-only: events are written by the services, never through the API.
export const auditRoutes: Router = Router({ mergeParams: true });

auditRoutes.get("/", requirePermission("audit:read"), auditController.listAuditEvents);
