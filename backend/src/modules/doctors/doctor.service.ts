import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { recordAudit } from "../audit/audit.service.js";
import { getDepartment } from "../departments/department.service.js";
import { getHospital } from "../hospitals/hospital.service.js";
import type {
  CreateDoctorInput,
  ListDoctorsQuery,
  SetDoctorDepartmentsInput,
  UpdateDoctorInput,
} from "./doctor.schema.js";

const doctorSelect = {
  id: true,
  hospitalId: true,
  registrationNumber: true,
  specialization: true,
  qualification: true,
  consultationFee: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  employee: {
    select: { id: true, fullName: true, employeeCode: true, designation: true, active: true },
  },
  departments: {
    select: { isPrimary: true, department: { select: { id: true, name: true, code: true } } },
    // Primary department first, then by name.
    orderBy: [{ isPrimary: "desc" }, { department: { name: "asc" } }],
  },
} satisfies Prisma.DoctorSelect;

type DoctorRow = Prisma.DoctorGetPayload<{ select: typeof doctorSelect }>;

export interface DoctorDto {
  id: number;
  hospitalId: number;
  registrationNumber: string;
  specialization: string;
  qualification: string | null;
  consultationFee: string;
  active: boolean;
  employee: {
    id: number;
    fullName: string;
    employeeCode: string;
    designation: string;
    active: boolean;
  };
  departments: { id: number; name: string; code: string; isPrimary: boolean }[];
  createdAt: Date;
  updatedAt: Date;
}

function toDoctorDto(row: DoctorRow): DoctorDto {
  const { consultationFee, departments, ...doctor } = row;
  return {
    ...doctor,
    // Prisma returns a Decimal object; toFixed(2) gives an exact string such as "500.00".
    consultationFee: consultationFee.toFixed(2),
    departments: departments.map(({ isPrimary, department }) => ({ ...department, isPrimary })),
  };
}

export interface DoctorList {
  data: DoctorDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listDoctors(hospitalId: number, query: ListDoctorsQuery): Promise<DoctorList> {
  await getHospital(hospitalId);

  const where: Prisma.DoctorWhereInput = { hospitalId };
  if (query.departmentId !== undefined) {
    // 404 instead of an empty list when the department belongs to another hospital.
    await getDepartment(hospitalId, query.departmentId);
    where.departments = { some: { departmentId: query.departmentId } };
  }
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    where.OR = [
      { employee: { fullName: { contains: query.search, mode: "insensitive" } } },
      { registrationNumber: { contains: query.search, mode: "insensitive" } },
      { specialization: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await prisma.$transaction([
    prisma.doctor.findMany({
      where,
      select: doctorSelect,
      orderBy: [{ employee: { fullName: "asc" } }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.doctor.count({ where }),
  ]);

  return {
    data: rows.map(toDoctorDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getDoctor(hospitalId: number, id: number): Promise<DoctorDto> {
  const row = await prisma.doctor.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: doctorSelect,
  });
  if (!row) {
    throw new NotFoundError(`Doctor ${id} not found in hospital ${hospitalId}`);
  }
  return toDoctorDto(row);
}

async function assertRegistrationAvailable(
  hospitalId: number,
  registrationNumber: string,
  exceptId?: number,
): Promise<void> {
  const existing = await prisma.doctor.findUnique({
    where: { hospitalId_registrationNumber: { hospitalId, registrationNumber } },
    select: { id: true },
  });
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`Registration number ${registrationNumber} is already in use`);
  }
}

async function getActiveEmployee(hospitalId: number, employeeId: number): Promise<{ id: number }> {
  const employee = await prisma.employee.findUnique({
    where: { id_hospitalId: { id: employeeId, hospitalId } },
    select: { id: true, active: true },
  });
  if (!employee) {
    throw new NotFoundError(`Staff ${employeeId} not found in hospital ${hospitalId}`);
  }
  if (!employee.active) {
    throw new ConflictError(`Staff ${employeeId} is inactive`);
  }
  return employee;
}

export async function createDoctor(
  hospitalId: number,
  input: CreateDoctorInput,
  actorUserId: number,
): Promise<DoctorDto> {
  const hospital = await getHospital(hospitalId);
  if (!hospital.active) {
    throw new ConflictError(`Hospital ${hospitalId} is inactive; reactivate it first`);
  }
  await getActiveEmployee(hospitalId, input.employeeId);
  const existingProfile = await prisma.doctor.findUnique({
    where: { employeeId_hospitalId: { employeeId: input.employeeId, hospitalId } },
    select: { id: true },
  });
  if (existingProfile) {
    throw new ConflictError(`Staff ${input.employeeId} already has doctor profile ${existingProfile.id}`);
  }
  await assertRegistrationAvailable(hospitalId, input.registrationNumber);

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.doctor.create({
      // Prisma accepts a decimal string for a Decimal column and stores it exactly.
      data: { ...input, hospitalId },
      select: doctorSelect,
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "doctor.create",
      resourceType: "doctor",
      resourceId: created.id,
      details: { employeeId: input.employeeId, registrationNumber: input.registrationNumber },
    });
    return created;
  });
  return toDoctorDto(row);
}

export async function updateDoctor(
  hospitalId: number,
  id: number,
  input: UpdateDoctorInput,
  actorUserId: number,
): Promise<DoctorDto> {
  const doctor = await getDoctor(hospitalId, id);
  if (input.registrationNumber) {
    await assertRegistrationAvailable(hospitalId, input.registrationNumber, id);
  }
  if (input.active === true && !doctor.active) {
    await getActiveEmployee(hospitalId, doctor.employee.id);
  }
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.doctor.update({
      where: { id_hospitalId: { id, hospitalId } },
      data: input,
      select: doctorSelect,
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: input.active === false ? "doctor.deactivate" : "doctor.update",
      resourceType: "doctor",
      resourceId: id,
      details: { fields: Object.keys(input) },
    });
    return updated;
  });
  return toDoctorDto(row);
}

export async function deactivateDoctor(
  hospitalId: number,
  id: number,
  actorUserId: number,
): Promise<DoctorDto> {
  return updateDoctor(hospitalId, id, { active: false }, actorUserId);
}

// Replaces the doctor's whole department list (PUT semantics); exactly one is primary.
export async function setDoctorDepartments(
  hospitalId: number,
  id: number,
  input: SetDoctorDepartmentsInput,
  actorUserId: number,
): Promise<DoctorDto> {
  await getDoctor(hospitalId, id);
  for (const departmentId of input.departmentIds) {
    const department = await getDepartment(hospitalId, departmentId);
    if (!department.active) {
      throw new ConflictError(`Department ${departmentId} is inactive`);
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.doctorDepartment.deleteMany({ where: { doctorId: id, hospitalId } });
    await tx.doctorDepartment.createMany({
      data: input.departmentIds.map((departmentId) => ({
        doctorId: id,
        departmentId,
        hospitalId,
        isPrimary: departmentId === input.primaryDepartmentId,
      })),
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "doctor.set_departments",
      resourceType: "doctor",
      resourceId: id,
      details: { departmentIds: input.departmentIds, primaryDepartmentId: input.primaryDepartmentId ?? null },
    });
  });

  return getDoctor(hospitalId, id);
}
