import { Router } from "express";
import * as branchController from "./branch.controller.js";

// mergeParams: expose :hospitalId from the parent path (/hospitals/:hospitalId/branches) in req.params.
export const branchRoutes: Router = Router({ mergeParams: true });

branchRoutes.get("/", branchController.listBranches);
branchRoutes.post("/", branchController.createBranch);
branchRoutes.get("/:id", branchController.getBranch);
branchRoutes.patch("/:id", branchController.updateBranch);
branchRoutes.delete("/:id", branchController.deactivateBranch);
