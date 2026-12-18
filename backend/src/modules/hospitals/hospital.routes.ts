import { Router } from "express";
import * as hospitalController from "./hospital.controller.js";

export const hospitalRoutes: Router = Router();

hospitalRoutes.get("/", hospitalController.listHospitals);
hospitalRoutes.post("/", hospitalController.createHospital);
hospitalRoutes.get("/:id", hospitalController.getHospital);
hospitalRoutes.patch("/:id", hospitalController.updateHospital);
hospitalRoutes.delete("/:id", hospitalController.deactivateHospital);
