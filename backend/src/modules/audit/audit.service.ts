import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type { ListAuditEventsQuery } from "./audit.schema.js";

type Db = Prisma.TransactionClient;

export interface AuditInput {
  hospitalId: number;
  actorUserId: number;
  action: string;
  resourceType: string;
  resourceId: number;
  // Never put passwords, tokens or clinical content here.
  details?: Prisma.InputJsonValue;
}

// Pass the `tx` of the change being audited, so the event and the change are saved together or not at all.
export async function recordAudit(db: Db, event: AuditInput): Promise<void> {
  await db.auditEvent.create({
    data: { ...event, resourceId: String(event.resourceId) },
  });
}

const auditEventSelect = {
  id: true,
  hospitalId: true,
  action: true,
  resourceType: true,
  resourceId: true,
  details: true,
  occurredAt: true,
  actorUser: { select: { id: true, email: true, fullName: true } },
} satisfies Prisma.AuditEventSelect;

export type AuditEventDto = Prisma.AuditEventGetPayload<{ select: typeof auditEventSelect }>;

export interface AuditEventList {
  data: AuditEventDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listAuditEvents(
  hospitalId: number,
  query: ListAuditEventsQuery,
): Promise<AuditEventList> {
  await getHospital(hospitalId);

  const where: Prisma.AuditEventWhereInput = { hospitalId };
  if (query.action) {
    where.action = query.action;
  }
  if (query.resourceType) {
    where.resourceType = query.resourceType;
  }
  if (query.resourceId) {
    where.resourceId = query.resourceId;
  }
  if (query.actorUserId !== undefined) {
    where.actorUserId = query.actorUserId;
  }

  const [data, total] = await prisma.$transaction([
    prisma.auditEvent.findMany({
      where,
      select: auditEventSelect,
      // Newest first; id breaks ties between events in the same millisecond.
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.auditEvent.count({ where }),
  ]);

  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}
