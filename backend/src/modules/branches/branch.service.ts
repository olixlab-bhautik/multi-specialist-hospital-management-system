import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type { CreateBranchInput, ListBranchesQuery, UpdateBranchInput } from "./branch.schema.js";

const branchSelect = {
  id: true,
  hospitalId: true,
  name: true,
  code: true,
  phone: true,
  address: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BranchSelect;

export type BranchDto = Prisma.BranchGetPayload<{ select: typeof branchSelect }>;

export interface BranchList {
  data: BranchDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listBranches(
  hospitalId: number,
  query: ListBranchesQuery,
): Promise<BranchList> {
  await getHospital(hospitalId);

  // Every query starts from hospitalId, so one hospital can never see another's branches.
  const where: Prisma.BranchWhereInput = { hospitalId };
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
    prisma.branch.findMany({
      where,
      select: branchSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.branch.count({ where }),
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

export async function getBranch(hospitalId: number, id: number): Promise<BranchDto> {
  // `id_hospitalId` is the compound unique key from @@unique([id, hospitalId]):
  // a branch id from another hospital is treated as not found.
  const branch = await prisma.branch.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: branchSelect,
  });
  if (!branch) {
    throw new NotFoundError(`Branch ${id} not found in hospital ${hospitalId}`);
  }
  return branch;
}

async function assertCodeAvailable(
  hospitalId: number,
  code: string,
  exceptId?: number,
): Promise<void> {
  const existing = await prisma.branch.findUnique({
    where: { hospitalId_code: { hospitalId, code } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Branch code ${code} is already in use in this hospital`);
  }
}

export async function createBranch(
  hospitalId: number,
  input: CreateBranchInput,
): Promise<BranchDto> {
  const hospital = await getHospital(hospitalId);
  if (!hospital.active) {
    throw new ConflictError(`Hospital ${hospitalId} is inactive; reactivate it before adding branches`);
  }
  await assertCodeAvailable(hospitalId, input.code);
  return prisma.branch.create({ data: { ...input, hospitalId }, select: branchSelect });
}

export async function updateBranch(
  hospitalId: number,
  id: number,
  input: UpdateBranchInput,
): Promise<BranchDto> {
  await getBranch(hospitalId, id);
  if (input.code) {
    await assertCodeAvailable(hospitalId, input.code, id);
  }
  if (input.active === false) {
    await assertNoActiveDepartments(hospitalId, id);
  }
  return prisma.branch.update({
    where: { id_hospitalId: { id, hospitalId } },
    data: input,
    select: branchSelect,
  });
}

async function assertNoActiveDepartments(hospitalId: number, branchId: number): Promise<void> {
  const activeDepartments = await prisma.department.count({
    where: { hospitalId, branchId, active: true },
  });
  if (activeDepartments > 0) {
    throw new ConflictError(
      `Branch ${branchId} has ${activeDepartments} active department(s); deactivate them first`,
    );
  }
}

export async function deactivateBranch(hospitalId: number, id: number): Promise<BranchDto> {
  await getBranch(hospitalId, id);
  await assertNoActiveDepartments(hospitalId, id);
  return prisma.branch.update({
    where: { id_hospitalId: { id, hospitalId } },
    data: { active: false },
    select: branchSelect,
  });
}
