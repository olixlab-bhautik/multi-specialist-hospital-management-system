import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.js";
import { hasPermission, verifyAccessToken } from "../modules/auth/auth.service.js";
import type { PermissionKey } from "../modules/roles/role.defaults.js";

// Declaration merging: adds an optional `auth` field to Express's own Request type.
declare global {
  namespace Express {
    interface Request {
      auth?: { userId: number };
    }
  }
}

// Reads "Authorization: Bearer <token>" and stores the user id on the request.
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new UnauthorizedError();
  }
  req.auth = { userId: verifyAccessToken(token) };
  next();
}

export function authUserId(req: Request): number {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  return req.auth.userId;
}

const hospitalIdSchema = z.coerce.number().int().positive();

// `param` is the URL parameter holding the hospital id: "hospitalId" on nested routes, "id" on /hospitals/:id.
export function requirePermission(permission: PermissionKey, param = "hospitalId"): RequestHandler {
  return async (req, _res, next) => {
    const userId = authUserId(req);
    const hospitalId = hospitalIdSchema.parse(req.params[param]);
    if (!(await hasPermission(userId, hospitalId, permission))) {
      throw new ForbiddenError(`Missing permission ${permission} in hospital ${hospitalId}`);
    }
    next();
  };
}
