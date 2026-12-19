import { z } from "zod";

const id = z.coerce.number().int().positive();

export const hospitalScopeParamsSchema = z.object({
  hospitalId: id,
});

export const listAuditEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().min(1).max(100).optional(),
  resourceType: z.string().trim().min(1).max(50).optional(),
  resourceId: z.string().trim().min(1).max(50).optional(),
  actorUserId: id.optional(),
});

export type ListAuditEventsQuery = z.infer<typeof listAuditEventsQuerySchema>;
