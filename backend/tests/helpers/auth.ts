import { prisma } from "../../src/lib/prisma.js";
import { signAccessToken } from "../../src/modules/auth/auth.service.js";
import { PERMISSIONS } from "../../src/modules/roles/role.defaults.js";
import { ensureDefaultRoles, syncPermissions } from "../../src/modules/roles/role.service.js";

let userCounter = 0;

// A role with every permission that is not hospital_admin, for tests that count admins.
export async function createAllPermissionsRole(hospitalId: number): Promise<void> {
  await syncPermissions(prisma);
  const permissions = await prisma.permission.findMany({
    where: { key: { in: PERMISSIONS.map((permission) => permission.key) } },
    select: { id: true },
  });
  await prisma.role.create({
    data: {
      hospitalId,
      key: "test_all",
      name: "Test All",
      permissions: { create: permissions.map((permission) => ({ permissionId: permission.id })) },
    },
  });
}

// Creates a user holding `roleKey` in each hospital and returns an Authorization header value.
// The token is signed directly, so tests do not pay for bcrypt on every login.
export async function authHeaderFor(
  hospitalIds: number[],
  roleKey = "hospital_admin",
): Promise<string> {
  userCounter += 1;
  const user = await prisma.user.create({
    data: {
      email: `tester${userCounter}@example.test`,
      passwordHash: "not-a-real-hash",
      fullName: `Tester ${userCounter}`,
    },
  });
  for (const hospitalId of hospitalIds) {
    await ensureDefaultRoles(prisma, hospitalId);
    const role = await prisma.role.findUniqueOrThrow({
      where: { hospitalId_key: { hospitalId, key: roleKey } },
    });
    const membership = await prisma.membership.create({ data: { userId: user.id, hospitalId } });
    await prisma.membershipRole.create({
      data: { membershipId: membership.id, roleId: role.id, hospitalId },
    });
  }
  const session = await prisma.refreshSession.create({
    data: { userId: user.id, tokenHash: `test-session-${userCounter}`, expiresAt: new Date(Date.now() + 900000) },
  });
  return `Bearer ${signAccessToken(user.id, session.id)}`;
}
