import type { Prisma } from "../../generated/prisma/client.js";
import { DEFAULT_ROLES, PERMISSIONS } from "./role.defaults.js";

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

// Creates any default role the hospital does not have yet and returns how many were created.
export async function ensureDefaultRoles(db: Db, hospitalId: number): Promise<number> {
  await syncPermissions(db);

  const permissions = await db.permission.findMany({ select: { id: true, key: true } });
  const permissionIdByKey = new Map(permissions.map((p) => [p.key, p.id]));

  const existingRoles = await db.role.findMany({ where: { hospitalId }, select: { key: true } });
  const existingKeys = new Set(existingRoles.map((role) => role.key));

  let created = 0;
  for (const template of DEFAULT_ROLES) {
    if (existingKeys.has(template.key)) {
      continue;
    }

    const rolePermissions = template.permissions.map((key) => {
      const permissionId = permissionIdByKey.get(key);
      if (permissionId === undefined) {
        throw new Error(`Permission ${key} is missing; syncPermissions did not run`);
      }
      return { permissionId };
    });

    await db.role.create({
      data: {
        hospitalId,
        key: template.key,
        name: template.name,
        description: template.description,
        isSystem: template.isSystem,
        // Nested create: inserts the role and its role_permissions rows together.
        permissions: { create: rolePermissions },
      },
    });
    created += 1;
  }

  return created;
}
