import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { lockHospitalAccess, requireDelegablePermissions } from "../auth/auth.service.js";
import { recordAudit } from "../audit/audit.service.js";
import { getHospital } from "../hospitals/hospital.service.js";
import { DEFAULT_ROLES, PERMISSIONS, type PermissionKey } from "./role.defaults.js";
import type {
  CreateRoleInput,
  ListRolesQuery,
  SetRolePermissionsInput,
  UpdateRoleInput,
} from "./role.schema.js";

// Accepts either the shared `prisma` client or the `tx` client inside prisma.$transaction,
// so callers decide whether these writes are part of a bigger transaction.
type Db = Prisma.TransactionClient;

export async function syncPermissions(db: Db): Promise<void> {
  // Inserts keys that are missing; existing rows are left alone, so this is safe to run repeatedly.
  await db.permission.createMany({
    data: PERMISSIONS.map(({ key, description }) => ({ key, description })),
    skipDuplicates: true,
  });
}

// Turns permission keys into the { permissionId } rows Prisma needs for role_permissions.
async function permissionRowsFor(
  db: Db,
  keys: readonly PermissionKey[],
): Promise<{ permissionId: number }[]> {
  await syncPermissions(db);
  const permissions = await db.permission.findMany({
    where: { key: { in: [...keys] } },
    select: { id: true },
  });
  return permissions.map((permission) => ({ permissionId: permission.id }));
}

// Creates any default role the hospital does not have yet and returns how many were created.
export async function ensureDefaultRoles(db: Db, hospitalId: number): Promise<number> {
  const existingRoles = await db.role.findMany({ where: { hospitalId }, select: { key: true } });
  const existingKeys = new Set(existingRoles.map((role) => role.key));

  let created = 0;
  for (const template of DEFAULT_ROLES) {
    if (existingKeys.has(template.key)) {
      continue;
    }
    await db.role.create({
      data: {
        hospitalId,
        key: template.key,
        name: template.name,
        description: template.description,
        isSystem: template.isSystem,
        // Nested create: inserts the role and its role_permissions rows together.
        permissions: { create: await permissionRowsFor(db, template.permissions) },
      },
    });
    created += 1;
  }

  return created;
}

export function listPermissions(): typeof PERMISSIONS {
  return PERMISSIONS;
}

const roleSelect = {
  id: true,
  hospitalId: true,
  key: true,
  name: true,
  description: true,
  isSystem: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  permissions: {
    select: { permission: { select: { key: true } } },
    orderBy: { permission: { key: "asc" } },
  },
  // _count asks the database to count related rows instead of loading them.
  _count: { select: { membershipRoles: true } },
} satisfies Prisma.RoleSelect;

type RoleRow = Prisma.RoleGetPayload<{ select: typeof roleSelect }>;

export interface RoleDto {
  id: number;
  hospitalId: number;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  active: boolean;
  permissions: string[];
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

// Flattens Prisma's nested shape into the simpler shape the API returns.
function toRoleDto(row: RoleRow): RoleDto {
  const { permissions, _count, ...role } = row;
  return {
    ...role,
    permissions: permissions.map((rolePermission) => rolePermission.permission.key),
    memberCount: _count.membershipRoles,
  };
}

export interface RoleList {
  data: RoleDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listRoles(hospitalId: number, query: ListRolesQuery): Promise<RoleList> {
  await getHospital(hospitalId);

  const where: Prisma.RoleWhereInput = { hospitalId };
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { key: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await prisma.$transaction([
    prisma.role.findMany({
      where,
      select: roleSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.role.count({ where }),
  ]);

  return {
    data: rows.map(toRoleDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getRole(hospitalId: number, id: number, db: Db = prisma): Promise<RoleDto> {
  const row = await db.role.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: roleSelect,
  });
  if (!row) {
    throw new NotFoundError(`Role ${id} not found in hospital ${hospitalId}`);
  }
  return toRoleDto(row);
}

function assertNotSystem(role: RoleDto, action: string): void {
  if (role.isSystem) {
    throw new ConflictError(`${role.name} is a system role and cannot be ${action}`);
  }
}

export async function createRole(
  hospitalId: number,
  input: CreateRoleInput,
  actorUserId: number,
): Promise<RoleDto> {
  const hospital = await getHospital(hospitalId);
  if (!hospital.active) {
    throw new ConflictError(`Hospital ${hospitalId} is inactive; reactivate it before adding roles`);
  }

  const existing = await prisma.role.findUnique({
    where: { hospitalId_key: { hospitalId, key: input.key } },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(`Role key ${input.key} is already in use in this hospital`);
  }

  const row = await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "roles:write");
    await requireDelegablePermissions(actorUserId, hospitalId, input.permissions, tx);
    const created = await tx.role.create({
      data: {
        hospitalId,
        key: input.key,
        name: input.name,
        description: input.description,
        permissions: { create: await permissionRowsFor(tx, input.permissions) },
      },
      select: roleSelect,
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "role.create",
      resourceType: "role",
      resourceId: created.id,
      details: { key: input.key, permissions: input.permissions },
    });
    return created;
  });
  return toRoleDto(row);
}

export async function updateRole(
  hospitalId: number,
  id: number,
  input: UpdateRoleInput,
  actorUserId: number,
): Promise<RoleDto> {
  const row = await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "roles:write");
    const role = await getRole(hospitalId, id, tx);
    if (input.active === false) assertNotSystem(role, "deactivated");
    if (input.active !== undefined) {
      await requireDelegablePermissions(actorUserId, hospitalId, role.permissions, tx);
    }
    const updated = await tx.role.update({
      where: { id_hospitalId: { id, hospitalId } },
      data: input,
      select: roleSelect,
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: input.active === false ? "role.deactivate" : "role.update",
      resourceType: "role",
      resourceId: id,
      details: { fields: Object.keys(input) },
    });
    return updated;
  });
  return toRoleDto(row);
}

// Replaces the role's whole permission set (PUT semantics).
export async function setRolePermissions(
  hospitalId: number,
  id: number,
  input: SetRolePermissionsInput,
  actorUserId: number,
): Promise<RoleDto> {
  // Delete + insert in one transaction, so the role is never left half-updated.
  const row = await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "roles:write");
    const role = await getRole(hospitalId, id, tx);
    assertNotSystem(role, "given different permissions");
    await requireDelegablePermissions(actorUserId, hospitalId, [...role.permissions, ...input.permissions], tx);
    await tx.rolePermission.deleteMany({ where: { roleId: id } });
    const rows = await permissionRowsFor(tx, input.permissions);
    await tx.rolePermission.createMany({
      data: rows.map(({ permissionId }) => ({ roleId: id, permissionId })),
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "role.set_permissions",
      resourceType: "role",
      resourceId: id,
      details: { permissions: input.permissions },
    });
    return tx.role.findUniqueOrThrow({ where: { id }, select: roleSelect });
  });
  return toRoleDto(row);
}

export async function deactivateRole(
  hospitalId: number,
  id: number,
  actorUserId: number,
): Promise<RoleDto> {
  return updateRole(hospitalId, id, { active: false }, actorUserId);
}
