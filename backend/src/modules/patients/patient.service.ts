import type { Prisma } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { lockHospitalAccess } from "../auth/auth.service.js";
import { recordAudit } from "../audit/audit.service.js";
import type { CreatePatientInput, ListPatientsQuery, UpdatePatientInput } from "./patient.schema.js";

const actorSelect = {
  user: { select: { id: true, fullName: true } },
  employee: { select: { id: true, employeeCode: true } },
} satisfies Prisma.MembershipSelect;

const patientSelect = {
  id: true,
  patientNumber: true,
  fullName: true,
  dateOfBirth: true,
  phone: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: actorSelect },
  updatedBy: { select: actorSelect },
  hospital: { select: { timezone: true } },
} satisfies Prisma.PatientSelect;

export interface PatientActor {
  userId: number;
  fullName: string;
  staffId: number | null;
  employeeCode: string | null;
}

export interface PatientDto {
  id: number;
  patientNumber: string;
  fullName: string;
  dateOfBirth: string;
  phone: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: PatientActor;
  updatedBy: PatientActor;
  timezone: string;
}

type Actor = Prisma.MembershipGetPayload<{ select: typeof actorSelect }>;

function toActor({ user, employee }: Actor): PatientActor {
  return {
    userId: user.id,
    fullName: user.fullName,
    staffId: employee?.id ?? null,
    employeeCode: employee?.employeeCode ?? null,
  };
}

function toDto(row: Prisma.PatientGetPayload<{ select: typeof patientSelect }>): PatientDto {
  const { hospital, ...patient } = row;
  return {
    ...patient,
    dateOfBirth: row.dateOfBirth.toISOString().slice(0, 10),
    timezone: hospital.timezone,
    createdBy: toActor(row.createdBy),
    updatedBy: toActor(row.updatedBy),
  };
}

export async function getPatient(hospitalId: number, id: number): Promise<PatientDto> {
  const patient = await prisma.patient.findUnique({
    where: { id_hospitalId: { id, hospitalId } },
    select: patientSelect,
  });
  if (!patient) throw new NotFoundError("Patient not found in this hospital");
  return toDto(patient);
}

interface PatientList {
  data: PatientDto[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export async function listPatients(hospitalId: number, query: ListPatientsQuery): Promise<PatientList> {
  const { page, pageSize, search, createdByUserId, registeredFrom, registeredTo } = query;
  const where: Prisma.PatientWhereInput = { hospitalId, createdByUserId };
  if (search) {
    const digits = search.replace(/\D/g, "");
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { patientNumber: { contains: search, mode: "insensitive" } },
    ];
    if (digits && /^\+?[\d ().-]+$/.test(search)) where.OR.push({ phone: { contains: digits } });
  }
  if (registeredFrom || registeredTo) {
    const hospital = await prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { timezone: true },
    });
    // Interpret both dates in the hospital's zone, including on daylight-saving changes.
    const [bounds] = await prisma.$queryRaw<{ startAt: Date | null; endAt: Date | null }[]>`
      SELECT CAST(${registeredFrom ?? null} AS date)::timestamp AT TIME ZONE ${hospital.timezone} AS "startAt",
        (CAST(${registeredTo ?? null} AS date) + 1)::timestamp AT TIME ZONE ${hospital.timezone} AS "endAt"
    `;
    where.createdAt = { gte: bounds.startAt ?? undefined, lt: bounds.endAt ?? undefined };
  }
  const [patients, total] = await prisma.$transaction([
    prisma.patient.findMany({
      where,
      select: patientSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.patient.count({ where }),
  ]);
  return {
    data: patients.map(toDto),
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function listRegistrars(hospitalId: number): Promise<PatientActor[]> {
  const members = await prisma.membership.findMany({
    where: { hospitalId, registeredPatients: { some: { hospitalId } } },
    select: actorSelect,
    orderBy: [{ user: { fullName: "asc" } }, { userId: "asc" }],
  });
  return members.map(toActor);
}

export async function createPatient(
  hospitalId: number,
  input: CreatePatientInput,
  actorUserId: number,
): Promise<PatientDto> {
  return prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "patients:write");
    // The atomic increment locks this hospital's counter until the patient and audit row commit.
    const [hospital] = await tx.hospital.updateManyAndReturn({
      where: { id: hospitalId, active: true },
      data: { patientSequence: { increment: 1 } },
      select: { patientSequence: true },
    });
    if (!hospital) throw new ConflictError("Reactivate the hospital before registering patients");
    const row = await tx.patient.create({
      data: {
        ...input,
        hospitalId,
        patientNumber: `PT-${String(hospital.patientSequence).padStart(4, "0")}`,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      },
      select: patientSelect,
    });
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "patient.create",
      resourceType: "patient",
      resourceId: row.id,
    });
    return toDto(row);
  });
}

export async function updatePatient(
  hospitalId: number,
  id: number,
  input: UpdatePatientInput,
  actorUserId: number,
): Promise<PatientDto> {
  return prisma.$transaction(async (tx) => {
    await lockHospitalAccess(tx, hospitalId, actorUserId, "patients:write");
    const [row] = await tx.patient.updateManyAndReturn({
      where: { hospitalId, id, hospital: { active: true } },
      data: { ...input, updatedByUserId: actorUserId },
      select: patientSelect,
    });
    if (!row) {
      const existing = await tx.patient.findUnique({
        where: { id_hospitalId: { id, hospitalId } },
        select: { id: true },
      });
      if (existing) throw new ConflictError("Reactivate the hospital before editing patient details");
      throw new NotFoundError("Patient not found in this hospital");
    }
    await recordAudit(tx, {
      hospitalId,
      actorUserId,
      action: "patient.update",
      resourceType: "patient",
      resourceId: id,
      details: { fields: Object.keys(input) },
    });
    return toDto(row);
  });
}
