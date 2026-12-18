import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { getBranch } from "../branches/branch.service.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type {
  CreateDepartmentInput,
  ListDepartmentsQuery,
  UpdateDepartmentInput,
} from "./department.schema.js";

const departmentSelect = {
  id: true,
  hospitalId: true,
  branchId: true,
  name: true,
  code: true,
  description: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  // A small nested object so a UI can show the branch name without a second request.
  branch: { select: { id: true, name: true, code: true } },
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
  if (query.branchId !== undefined) {
    // 404 instead of an empty list when the branch belongs to another hospital.
    await getBranch(hospitalId, query.branchId);
    where.branchId = query.branchId;
  }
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
async function assertNameAvailable(branchId: number, name: string, exceptId?: number): Promise<void> {
  const existing = await prisma.department.findFirst({
    where: { branchId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Department "${name}" already exists in this branch`);
  }
}

async function assertCodeAvailable(branchId: number, code: string, exceptId?: number): Promise<void> {
  const existing = await prisma.department.findUnique({
    where: { branchId_code: { branchId, code } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Department code ${code} is already in use in this branch`);
  }
}

async function assertBranchActive(hospitalId: number, branchId: number): Promise<void> {
  const branch = await getBranch(hospitalId, branchId);
  if (!branch.active) {
    throw new ConflictError(`Branch ${branchId} is inactive; reactivate it first`);
  }
}

export async function createDepartment(
  hospitalId: number,
  input: CreateDepartmentInput,
): Promise<DepartmentDto> {
  await assertBranchActive(hospitalId, input.branchId);
  await assertNameAvailable(input.branchId, input.name);
  await assertCodeAvailable(input.branchId, input.code);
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
    await assertNameAvailable(department.branchId, input.name, id);
  }
  if (input.code) {
    await assertCodeAvailable(department.branchId, input.code, id);
  }
  if (input.active === true && !department.active) {
    await assertBranchActive(hospitalId, department.branchId);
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
