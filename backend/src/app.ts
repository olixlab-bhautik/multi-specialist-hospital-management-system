import express, { type Express } from "express";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { departmentRoutes } from "./modules/departments/department.routes.js";
import { doctorRoutes } from "./modules/doctors/doctor.routes.js";
import { hospitalRoutes } from "./modules/hospitals/hospital.routes.js";
import { permissionRoutes, roleRoutes } from "./modules/roles/role.routes.js";
import { staffRoutes } from "./modules/staff/staff.routes.js";

export function createApp(): Express {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1/auth", authRoutes);

  // Everything below needs a valid access token; each route then checks its own permission.
  app.use("/api/v1/hospitals", requireAuth);
  app.use("/api/v1/permissions", requireAuth);

  app.use("/api/v1/hospitals", hospitalRoutes);
  app.use("/api/v1/hospitals/:hospitalId/departments", departmentRoutes);
  app.use("/api/v1/hospitals/:hospitalId/roles", roleRoutes);
  app.use("/api/v1/hospitals/:hospitalId/staff", staffRoutes);
  app.use("/api/v1/hospitals/:hospitalId/doctors", doctorRoutes);
  app.use("/api/v1/hospitals/:hospitalId/audit-events", auditRoutes);
  app.use("/api/v1/permissions", permissionRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
