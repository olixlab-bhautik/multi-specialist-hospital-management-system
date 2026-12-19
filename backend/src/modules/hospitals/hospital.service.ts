import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { ensureDefaultRoles } from "../roles/role.service.js";
import type {
  CreateHospitalInput,
  ListHospitalsQuery,
  UpdateHospitalInput,
} from "./hospital.schema.js";

// The exact columns the API returns; new table columns stay private until added here.
const hospitalSelect = {
  id: true,
  name: true,
  code: true,
  timezone: true,
  phone: true,
  email: true,
  address: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.HospitalSelect;

export type HospitalDto = Prisma.HospitalGetPayload<{ select: typeof hospitalSelect }>;

export interface HospitalList {
  data: HospitalDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

// Only hospitals where the caller has an active membership.
export async function listHospitals(userId: number, query: ListHospitalsQuery): Promise<HospitalList> {
  const where: Prisma.HospitalWhereInput = { memberships: { some: { userId, active: true } } };
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { code: { contains: query.search, mode: "insensitive" } },
    ];
  }

  // Both queries in one transaction so `total` matches the page we return.
  const [data, total] = await prisma.$transaction([
    prisma.hospital.findMany({
      where,
      select: hospitalSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.hospital.count({ where }),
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

export async function getHospital(id: number): Promise<HospitalDto> {
  const hospital = await prisma.hospital.findUnique({ where: { id }, select: hospitalSelect });
  if (!hospital) {
    throw new NotFoundError(`Hospital ${id} not found`);
  }
  return hospital;
}

async function assertCodeAvailable(code: string, exceptId?: number): Promise<void> {
  const existing = await prisma.hospital.findUnique({ where: { code }, select: { id: true } });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Hospital code ${code} is already in use`);
  }
}

// The creator becomes the new hospital's admin, so someone can manage it straight away.
export async function createHospital(
  userId: number,
  input: CreateHospitalInput,
): Promise<HospitalDto> {
  await assertCodeAvailable(input.code);

  // Interactive transaction: if any later step fails, the hospital insert is rolled back too.
  return prisma.$transaction(async (tx) => {
    const hospital = await tx.hospital.create({ data: input, select: hospitalSelect });
    await ensureDefaultRoles(tx, hospital.id);
    const admin = await tx.role.findUniqueOrThrow({
      where: { hospitalId_key: { hospitalId: hospital.id, key: "hospital_admin" } },
      select: { id: true },
    });
    const membership = await tx.membership.create({
      data: { userId, hospitalId: hospital.id },
      select: { id: true },
    });
    await tx.membershipRole.create({
      data: { membershipId: membership.id, roleId: admin.id, hospitalId: hospital.id },
    });
    return hospital;
  });
}

export async function updateHospital(
  id: number,
  input: UpdateHospitalInput,
): Promise<HospitalDto> {
  await getHospital(id);
  if (input.code) {
    await assertCodeAvailable(input.code, id);
  }
  return prisma.hospital.update({ where: { id }, data: input, select: hospitalSelect });
}

// Hospitals are never removed: other records point at them, so "delete" means deactivate.
export async function deactivateHospital(id: number): Promise<HospitalDto> {
  await getHospital(id);
  return prisma.hospital.update({ where: { id }, data: { active: false }, select: hospitalSelect });
}
