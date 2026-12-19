import type { Request, Response } from "express";
import { authUserId } from "../../middleware/auth.js";
import { loginSchema, refreshTokenSchema } from "./auth.schema.js";
import * as authService from "./auth.service.js";

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  res.json(await authService.login(input));
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const input = refreshTokenSchema.parse(req.body);
  res.json(await authService.refreshTokens(input));
}

export async function logout(req: Request, res: Response): Promise<void> {
  const input = refreshTokenSchema.parse(req.body);
  await authService.logout(input);
  res.status(204).end();
}

export async function me(req: Request, res: Response): Promise<void> {
  res.json(await authService.getMe(authUserId(req)));
}
