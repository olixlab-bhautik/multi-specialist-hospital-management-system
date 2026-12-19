import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type {
  CreateDepartmentInput,
  ListDepartmentsQuery,
  UpdateDepartmentInput,
} from "./department.schema.js";

const departmentSelect = {
  id: true,
  hospitalId: true,
  name: true,
  code: true,
  description: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DepartmentSelect;

export type DepartmentDto = Prisma.DepartmentGetPayload<{ select: typeof departmentSelect }>;

export interface DepartmentList {
  data: DepartmentDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listDepartments(
  hospitalId: number,
  query: ListDepartmentsQuery,
): Promise<DepartmentList> {
  await getHospital(hospitalId);

  const where: Prisma.DepartmentWhereInput = { hospitalId };
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { code: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [data, total] = await prisma.$transaction([
    prisma.department.findMany({
      where,
      select: departmentSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.department.count({ where }),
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

export async function getDepartment(hospitalId: number, id: number): Promise<DepartmentDto> {
  const department = await prisma.department.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: departmentSelect,
  });
  if (!department) {
    throw new NotFoundError(`Department ${id} not found in hospital ${hospitalId}`);
  }
  return department;
}

// The database unique index is case-sensitive, so "cardiology" vs "Cardiology" is checked here.
async function assertNameAvailable(
  hospitalId: number,
  name: string,
  exceptId?: number,
): Promise<void> {
  const existing = await prisma.department.findFirst({
    where: { hospitalId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Department "${name}" already exists in this hospital`);
  }
}

async function assertCodeAvailable(
  hospitalId: number,
  code: string,
  exceptId?: number,
): Promise<void> {
  const existing = await prisma.department.findUnique({
    where: { hospitalId_code: { hospitalId, code } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Department code ${code} is already in use in this hospital`);
  }
}

async function assertHospitalActive(hospitalId: number): Promise<void> {
  const hospital = await getHospital(hospitalId);
  if (!hospital.active) {
    throw new ConflictError(`Hospital ${hospitalId} is inactive; reactivate it first`);
  }
}

export async function createDepartment(
  hospitalId: number,
  input: CreateDepartmentInput,
): Promise<DepartmentDto> {
  await assertHospitalActive(hospitalId);
  await assertNameAvailable(hospitalId, input.name);
  await assertCodeAvailable(hospitalId, input.code);
  return prisma.department.create({
    data: { ...input, hospitalId },
    select: departmentSelect,
  });
}

export async function updateDepartment(
  hospitalId: number,
  id: number,
  input: UpdateDepartmentInput,
): Promise<DepartmentDto> {
  const department = await getDepartment(hospitalId, id);
  if (input.name) {
    await assertNameAvailable(hospitalId, input.name, id);
  }
  if (input.code) {
    await assertCodeAvailable(hospitalId, input.code, id);
  }
  if (input.active === true && !department.active) {
    await assertHospitalActive(hospitalId);
  }
  return prisma.department.update({
    where: { id_hospitalId: { id, hospitalId } },
    data: input,
    select: departmentSelect,
  });
}

export async function deactivateDepartment(hospitalId: number, id: number): Promise<DepartmentDto> {
  await getDepartment(hospitalId, id);
  return prisma.department.update({
    where: { id_hospitalId: { id, hospitalId } },
    data: { active: false },
    select: departmentSelect,
  });
}
