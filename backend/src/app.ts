import express, { type Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { departmentRoutes } from "./modules/departments/department.routes.js";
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
  app.use("/api/v1/hospitals", hospitalRoutes);
  app.use("/api/v1/hospitals/:hospitalId/departments", departmentRoutes);
  app.use("/api/v1/hospitals/:hospitalId/roles", roleRoutes);
  app.use("/api/v1/hospitals/:hospitalId/staff", staffRoutes);
  app.use("/api/v1/permissions", permissionRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
