import bcrypt from "bcrypt";
import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { lockAccount, lockHospitalAccess, requireDelegablePermissions } from "../auth/auth.service.js";
import { recordAudit } from "../audit/audit.service.js";
import { getDepartment } from "../departments/department.service.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type {
  CreateStaffInput,
  ListStaffQuery,
  SetStaffRolesInput,
  UpdateStaffInput,
} from "./staff.schema.js";

// Each +1 doubles the hashing time; 10 takes roughly 50-100 ms.
const BCRYPT_ROUNDS = 10;
const ADMIN_ROLE_KEY = "hospital_admin";

const staffSelect = {
  id: true,
  hospitalId: true,
  employeeCode: true,
  fullName: true,
  designation: true,
  joinedOn: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { id: true, name: true, code: true } },
  // Login details come from users + memberships; the password hash is never selected.
  membership: {
    select: {
      active: true,
      user: { select: { id: true, email: true } },
      roles: {
        select: { role: { select: { id: true, key: true, name: true } } },
        orderBy: { role: { name: "asc" } },
      },
    },
  },
} satisfies Prisma.EmployeeSelect;

type StaffRow = Prisma.EmployeeGetPayload<{ select: typeof staffSelect }>;

export interface StaffDto {
  id: number;
  hospitalId: number;
  employeeCode: string;
  fullName: string;
  designation: string;
  joinedOn: string;
  active: boolean;
  department: { id: number; name: string; code: string } | null;
  login: { userId: number; email: string; active: boolean } | null;
  roles: { id: number; key: string; name: string }[];
  createdAt: Date;
  updatedAt: Date;
}

function toStaffDto(row: StaffRow): StaffDto {
  const { membership, joinedOn, ...staff } = row;
  return {
    ...staff,
    // "2026-01-15T00:00:00.000Z" → "2026-01-15"
    joinedOn: joinedOn.toISOString().slice(0, 10),
    login: membership
      ? { userId: membership.user.id, email: membership.user.email, active: membership.active }
      : null,
    roles: membership ? membership.roles.map((membershipRole) => membershipRole.role) : [],
  };
}

export interface StaffList {
  data: StaffDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listStaff(hospitalId: number, query: ListStaffQuery): Promise<StaffList> {
  await getHospital(hospitalId);

  const where: Prisma.EmployeeWhereInput = { hospitalId };
  if (query.departmentId !== undefined) {
    // 404 instead of an empty list when the department belongs to another hospital.
    await getDepartment(hospitalId, query.departmentId);
    where.departmentId = query.departmentId;
  }
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: "insensitive" } },
      { employeeCode: { contains: query.search, mode: "insensitive" } },
      { designation: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await prisma.$transaction([
    prisma.employee.findMany({
      where,
      select: staffSelect,
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.employee.count({ where }),
  ]);

  return {
    data: rows.map(toStaffDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getStaff(hospitalId: number, id: number, db: Prisma.TransactionClient = prisma): Promise<StaffDto> {
  const row = await db.employee.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: staffSelect,
  });
  if (!row) {
    throw new NotFoundError(`Staff ${id} not found in hospital ${hospitalId}`);
  }
  return toStaffDto(row);
}

async function assertHospitalActive(hospitalId: number): Promise<void> {
  const hospital = await getHospital(hospitalId);
  if (!hospital.active) {
    throw new ConflictError(`Hospital ${hospitalId} is inactive; reactivate it first`);
  }
}

async function assertDepartmentActive(hospitalId: number, departmentId: number): Promise<void> {
  const department = await getDepartment(hospitalId, departmentId);
  if (!department.active) {
    throw new ConflictError(`Department ${departmentId} is inactive`);
  }
}

async function assertEmployeeCodeAvailable(
  tx: Prisma.TransactionClient,
  hospitalId: number,
  employeeCode: string,
  exceptId?: number,
): Promise<void> {
  const existing = await tx.employee.findUnique({
    where: { hospitalId_employeeCode: { hospitalId, employeeCode } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Employee code ${employeeCode} is already in use in this hospital`);
  }
}

async function generateEmployeeCode(tx: Prisma.TransactionClient, hospitalId: number): Promise<string> {
  // Staff writes hold the hospital lock. Skip codes assigned manually and commit the counter with the new employee.
  while (true) {
    const { employeeSequence } = await tx.hospital.update({
      where: { id: hospitalId },
      data: { employeeSequence: { increment: 1 } },
      select: { employeeSequence: true },
    });
    const code = `EMP-${String(employeeSequence).padStart(3, "0")}`;
    const existing = await tx.employee.findUnique({
      where: { hospitalId_employeeCode: { hospitalId, employeeCode: code } },
      select: { id: true },
    });
    if (!existing) return code;
  }
}

async function assertEmailAvailable(email: string): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new ConflictError(`Email ${email} is already registered`);
  }
}

// Returns the roles so callers can check their keys; every id must be an active role of this hospital.
async function getAssignableRoles(
  hospitalId: number,
  roleIds: number[],
  db: Prisma.TransactionClient,
): Promise<{ id: number; key: string; active: boolean }[]> {
  const roles = await db.role.findMany({
    where: { hospitalId, id: { in: roleIds } },
    select: { id: true, key: true, active: true },
  });
  const missing = roleIds.filter((roleId) => !roles.some((role) => role.id === roleId));
  if (missing.length > 0) {
    throw new NotFoundError(`Role(s) ${missing.join(", ")} not found in hospital ${hospitalId}`);
  }
  const inactive = roles.filter((role) => !role.active);
  if (inactive.length > 0) {
    throw new ConflictError(`Role(s) ${inactive.map((role) => role.key).join(", ")} are inactive`);
  }
  return roles;
}

async function checkRoleDelegation(
  tx: Prisma.TransactionClient, hospitalId: number, actorUserId: number, roleIds: number[],
): Promise<void> {
  if (roleIds.length === 0) return;
  const rows = await tx.rolePermission.findMany({
    where: { role: { hospitalId, id: { in: roleIds } } },
    select: { permission: { select: { key: true } } },
  });
  await requireDelegablePermissions(actorUserId, hospitalId, rows.map((r) => r.permission.key), tx);
}

// The hospital must always keep at least one active member holding hospital_admin.
async function assertAnotherAdminExists(tx: Prisma.TransactionClient, hospitalId: number, userId: number): Promise<void> {
  const otherAdmins = await tx.membershipRole.count({
    where: {
      hospitalId,
      role: { key: ADMIN_ROLE_KEY, active: true },
      membership: { active: true, userId: { not: userId }, user: { active: true } },
    },
  });
  if (otherAdmins === 0) {
    throw new ConflictError("This is the last active hospital admin; make someone else admin first");
  }
}

function isActiveAdmin(staff: StaffDto): staff is StaffDto & { login: NonNullable<StaffDto["login"]> } {
  return (
    staff.active && staff.login !== null && staff.roles.some((role) => role.key === ADMIN_ROLE_KEY)
  );
}

export async function createStaff(
  hospitalId: number,
  input: CreateStaffInput,
  actorUserId: number,
): Promise<StaffDto> {
  await assertHospitalActive(hospitalId);
  if (input.departmentId) {
    await assertDepartmentActive(hospitalId, input.departmentId);
  }

  const { login, roleIds, employeeCode: requestedCode, ...employee } = input;
  let passwordHash: string | null = null;
  if (login) {
    await assertEmailAvailable(login.email);
    // Hashing is slow on purpose. bcrypt's async hash runs on libuv's thread pool, so the event loop
    // keeps serving other requests; doing it before the transaction keeps the transaction short.
    passwordHash = await bcrypt.hash(login.password, BCRYPT_ROUNDS);
  }

  // user → membership → membership_roles → employee: all rows are created, or none.
  const id = await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "staff:write");
    await getAssignableRoles(hospitalId, roleIds, tx);
    await checkRoleDelegation(tx, hospitalId, actorUserId, roleIds);
    const employeeCode = requestedCode ?? (await generateEmployeeCode(tx, hospitalId));
    if (requestedCode !== undefined) await assertEmployeeCodeAvailable(tx, hospitalId, employeeCode);
    let userId: number | null = null;
    if (login && passwordHash) {
      const user = await tx.user.create({
        data: { email: login.email, passwordHash, fullName: employee.fullName },
        select: { id: true },
      });
      const membership = await tx.membership.create({
        data: { userId: user.id, hospitalId },
        select: { id: true },
      });
      await tx.membershipRole.createMany({
        data: roleIds.map((roleId) => ({ membershipId: membership.id, roleId, hospitalId })),
      });
      userId = user.id;
    }
    const created = await tx.employee.create({
      data: { ...employee, employeeCode, hospitalId, userId },
      select: { id: true },
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "staff.create",
      resourceType: "staff",
      resourceId: created.id,
      details: { employeeCode, withLogin: userId !== null, roleIds },
    });
    return created.id;
  });

  return getStaff(hospitalId, id);
}

export async function updateStaff(
  hospitalId: number,
  id: number,
  input: UpdateStaffInput,
  actorUserId: number,
): Promise<StaffDto> {
  const staff = await getStaff(hospitalId, id);
  if (input.departmentId && input.departmentId !== staff.department?.id) {
    await assertDepartmentActive(hospitalId, input.departmentId);
  }
  if (input.active === true && !staff.active) await assertHospitalActive(hospitalId);

  await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "staff:write");
    const current = await getStaff(hospitalId, id, tx);
    if (input.employeeCode) await assertEmployeeCodeAvailable(tx, hospitalId, input.employeeCode, id);
    if (current.login && (input.active !== undefined || input.fullName !== undefined)) {
      await checkRoleDelegation(tx, hospitalId, actorUserId, current.roles.map((role) => role.id));
      await lockAccount(tx, current.login.userId);
    }
    if (input.active === false && isActiveAdmin(current)) {
      await assertAnotherAdminExists(tx, hospitalId, current.login.userId);
    }
    await tx.employee.update({ where: { id_hospitalId: { id, hospitalId } }, data: input });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: input.active === false ? "staff.deactivate" : "staff.update",
      resourceType: "staff",
      resourceId: id,
      details: { fields: Object.keys(input) },
    });
    if (input.active === false) {
      // An inactive employee cannot stay bookable as a doctor.
      await tx.doctor.updateMany({ where: { employeeId: id, hospitalId }, data: { active: false } });
    }
    if (!current.login) {
      return;
    }
    // Keep the login in step with the staff record: an inactive employee cannot sign in.
    if (input.active !== undefined) {
      await tx.membership.update({
        where: { userId_hospitalId: { userId: current.login.userId, hospitalId } },
        data: { active: input.active },
      });
    }
    if (input.active === false &&
        !(await tx.membership.count({ where: { userId: current.login.userId, active: true } }))) {
      await tx.refreshSession.updateMany({
        where: { userId: current.login.userId, revokedAt: null }, data: { revokedAt: new Date() },
      });
    }
    if (input.fullName) {
      await tx.user.update({ where: { id: current.login.userId }, data: { fullName: input.fullName } });
    }
  });

  return getStaff(hospitalId, id);
}

export async function deactivateStaff(
  hospitalId: number,
  id: number,
  actorUserId: number,
): Promise<StaffDto> {
  return updateStaff(hospitalId, id, { active: false }, actorUserId);
}

// Replaces the staff member's whole role set (PUT semantics).
export async function setStaffRoles(
  hospitalId: number,
  id: number,
  input: SetStaffRolesInput,
  actorUserId: number,
): Promise<StaffDto> {
  // Delete + insert in one transaction, so the member is never left without their roles.
  await prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "staff:write");
    const staff = await getStaff(hospitalId, id, tx);
    if (!staff.login) {
      throw new ConflictError(`Staff ${id} has no login; roles can only be given to staff with a login`);
    }
    const roles = await getAssignableRoles(hospitalId, input.roleIds, tx);
    await checkRoleDelegation(tx, hospitalId, actorUserId, [...staff.roles.map((role) => role.id), ...input.roleIds]);
    const keepsAdmin = roles.some((role) => role.key === ADMIN_ROLE_KEY);
    const userId = staff.login.userId;
    if (!keepsAdmin && isActiveAdmin(staff)) await assertAnotherAdminExists(tx, hospitalId, userId);
    const membership = await tx.membership.findUniqueOrThrow({
      where: { userId_hospitalId: { userId, hospitalId } },
      select: { id: true },
    });
    await tx.membershipRole.deleteMany({ where: { membershipId: membership.id } });
    await tx.membershipRole.createMany({
      data: input.roleIds.map((roleId) => ({ membershipId: membership.id, roleId, hospitalId })),
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "staff.set_roles",
      resourceType: "staff",
      resourceId: id,
      details: { roleIds: input.roleIds },
    });
  });

  return getStaff(hospitalId, id);
}
