import express, { type Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { hospitalRoutes } from "./modules/hospitals/hospital.routes.js";

export function createApp(): Express {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1/hospitals", hospitalRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
