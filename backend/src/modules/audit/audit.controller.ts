import type { Request, Response } from "express";
import { hospitalScopeParamsSchema, listAuditEventsQuerySchema } from "./audit.schema.js";
import * as auditService from "./audit.service.js";

export async function listAuditEvents(req: Request, res: Response): Promise<void> {
  const { hospitalId } = hospitalScopeParamsSchema.parse(req.params);
  const query = listAuditEventsQuerySchema.parse(req.query);
  res.json(await auditService.listAuditEvents(hospitalId, query));
}
