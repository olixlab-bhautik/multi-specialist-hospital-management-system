import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const doctorsOf = (hospitalId: number | string) => `/api/v1/hospitals/${hospitalId}/doctors`;

let api: ReturnType<typeof request.agent>;
let hospitalA: number;
let hospitalB: number;
let employeeA1: number;
let employeeA2: number;
let employeeB1: number;
let cardiology: number;
let neurology: number;
let oncologyOfB: number;

async function createEmployee(hospitalId: number, employeeCode: string, fullName: string) {
  const employee = await prisma.employee.create({
    data: {
      hospitalId,
      employeeCode,
      fullName,
      designation: "Consultant",
      joinedOn: new Date("2026-01-15T00:00:00Z"),
    },
  });
  return employee.id;
}

async function createDoctor(hospitalId: number, body: object) {
  return api.post(doctorsOf(hospitalId)).send(body);
}

const profile = {
  registrationNumber: "mmc-2019-123",
  specialization: "Cardiology",
  qualification: "MBBS, MD",
  consultationFee: "500",
};

beforeEach(async () => {
  await resetDatabase();
  const a = await prisma.hospital.create({
    data: { name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" },
  });
  const b = await prisma.hospital.create({
    data: { name: "Green Valley Hospital", code: "GVH", timezone: "Asia/Kolkata" },
  });
  hospitalA = a.id;
  hospitalB = b.id;
  api = request.agent(app).set("Authorization", await authHeaderFor([hospitalA, hospitalB]));

  employeeA1 = await createEmployee(hospitalA, "EMP-001", "Dr Kavya Rao");
  employeeA2 = await createEmployee(hospitalA, "EMP-002", "Dr Arjun Mehta");
  employeeB1 = await createEmployee(hospitalB, "EMP-001", "Dr Other Hospital");

  const department = (hospitalId: number, name: string, code: string) =>
    prisma.department.create({ data: { hospitalId, name, code } });
  cardiology = (await department(hospitalA, "Cardiology", "CARD")).id;
  neurology = (await department(hospitalA, "Neurology", "NEURO")).id;
  oncologyOfB = (await department(hospitalB, "Oncology", "ONC")).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals/:hospitalId/doctors", () => {
  it("creates a doctor profile for a staff member", async () => {
    const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hospitalId: hospitalA,
      registrationNumber: "MMC-2019-123",
      specialization: "Cardiology",
      qualification: "MBBS, MD",
      consultationFee: "500.00",
      active: true,
      employee: { id: employeeA1, fullName: "Dr Kavya Rao", employeeCode: "EMP-001" },
      departments: [],
    });
  });

  it("keeps money exact", async () => {
    const res = await createDoctor(hospitalA, {
      ...profile,
      employeeId: employeeA1,
      consultationFee: "1234567.89",
    });

    expect(res.body.consultationFee).toBe("1234567.89");
  });

  it("rejects invalid input with 422", async () => {
    const res = await createDoctor(hospitalA, {
      employeeId: "x",
      registrationNumber: "a",
      specialization: "C",
      consultationFee: 500,
    });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(
      expect.arrayContaining(["employeeId", "registrationNumber", "specialization", "consultationFee"]),
    );
  });

  it("rejects a negative or over-precise fee with 422", async () => {
    for (const consultationFee of ["-1", "10.555", "abc"]) {
      const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1, consultationFee });
      expect(res.status, consultationFee).toBe(422);
    }
  });

  it("returns 404 for a staff member of another hospital", async () => {
    const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeB1 });

    expect(res.status).toBe(404);
  });

  it("rejects an inactive staff member with 409", async () => {
    await prisma.employee.update({ where: { id: employeeA1 }, data: { active: false } });
    const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });

    expect(res.status).toBe(409);
  });

  it("rejects a second profile for the same staff member with 409", async () => {
    await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    const res = await createDoctor(hospitalA, {
      ...profile,
      employeeId: employeeA1,
      registrationNumber: "OTHER-1",
    });

    expect(res.status).toBe(409);
  });

  it("rejects a duplicate registration number with 409, but allows it in another hospital", async () => {
    await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    const duplicate = await createDoctor(hospitalA, { ...profile, employeeId: employeeA2 });
    const otherHospital = await createDoctor(hospitalB, { ...profile, employeeId: employeeB1 });

    expect(duplicate.status).toBe(409);
    expect(otherHospital.status).toBe(201);
  });
});

describe("GET /hospitals/:hospitalId/doctors", () => {
  beforeEach(async () => {
    const first = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    await createDoctor(hospitalA, {
      ...profile,
      employeeId: employeeA2,
      registrationNumber: "MMC-2020-456",
      specialization: "Neurology",
    });
    await createDoctor(hospitalB, { ...profile, employeeId: employeeB1 });
    await api
      .put(`${doctorsOf(hospitalA)}/${first.body.id}/departments`)
      .send({ departmentIds: [cardiology], primaryDepartmentId: cardiology });
  });

  it("lists only this hospital's doctors, sorted by name", async () => {
    const res = await api.get(doctorsOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.map((d: { employee: { fullName: string } }) => d.employee.fullName)).toEqual([
      "Dr Arjun Mehta",
      "Dr Kavya Rao",
    ]);
  });

  it("searches by name, registration number and specialization", async () => {
    const byName = await api.get(`${doctorsOf(hospitalA)}?search=kavya`);
    const byRegistration = await api.get(`${doctorsOf(hospitalA)}?search=2020`);
    const bySpecialization = await api.get(`${doctorsOf(hospitalA)}?search=neuro`);

    expect(byName.body.data).toHaveLength(1);
    expect(byRegistration.body.data[0].registrationNumber).toBe("MMC-2020-456");
    expect(bySpecialization.body.data[0].specialization).toBe("Neurology");
  });

  it("filters by department and active flag", async () => {
    const byDepartment = await api.get(`${doctorsOf(hospitalA)}?departmentId=${cardiology}`);
    expect(byDepartment.body.data.map((d: { employee: { id: number } }) => d.employee.id)).toEqual([
      employeeA1,
    ]);

    const inactive = await api.get(`${doctorsOf(hospitalA)}?active=false`);
    expect(inactive.body.data).toEqual([]);
  });

  it("returns 404 when filtering by another hospital's department", async () => {
    const res = await api.get(`${doctorsOf(hospitalA)}?departmentId=${oncologyOfB}`);

    expect(res.status).toBe(404);
  });
});

describe("GET /hospitals/:hospitalId/doctors/:id", () => {
  it("hides another hospital's doctor with 404", async () => {
    const created = await createDoctor(hospitalB, { ...profile, employeeId: employeeB1 });
    const res = await api.get(`${doctorsOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/doctors/:id", () => {
  let doctorId: number;

  beforeEach(async () => {
    const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    doctorId = res.body.id;
    await createDoctor(hospitalA, { ...profile, employeeId: employeeA2, registrationNumber: "MMC-2" });
  });

  it("updates given fields only", async () => {
    const res = await api
      .patch(`${doctorsOf(hospitalA)}/${doctorId}`)
      .send({ consultationFee: "650.5", qualification: null });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ consultationFee: "650.50", qualification: null, specialization: "Cardiology" });
  });

  it("rejects a registration number used by another doctor with 409", async () => {
    const res = await api.patch(`${doctorsOf(hospitalA)}/${doctorId}`).send({ registrationNumber: "mmc-2" });

    expect(res.status).toBe(409);
  });

  it("refuses to change the staff member with 422", async () => {
    const res = await api.patch(`${doctorsOf(hospitalA)}/${doctorId}`).send({ employeeId: employeeA2 });

    expect(res.status).toBe(422);
  });

  it("refuses to reactivate while the staff member is inactive with 409", async () => {
    await api.delete(`${doctorsOf(hospitalA)}/${doctorId}`);
    await prisma.employee.update({ where: { id: employeeA1 }, data: { active: false } });

    const res = await api.patch(`${doctorsOf(hospitalA)}/${doctorId}`).send({ active: true });

    expect(res.status).toBe(409);
  });
});

describe("PUT /hospitals/:hospitalId/doctors/:id/departments", () => {
  let doctorId: number;

  beforeEach(async () => {
    const res = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    doctorId = res.body.id;
  });

  it("replaces the department list with one primary department first", async () => {
    const res = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [cardiology, neurology], primaryDepartmentId: neurology });

    expect(res.status).toBe(200);
    expect(res.body.departments).toEqual([
      { id: neurology, name: "Neurology", code: "NEURO", isPrimary: true },
      { id: cardiology, name: "Cardiology", code: "CARD", isPrimary: false },
    ]);

    const cleared = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [] });
    expect(cleared.body.departments).toEqual([]);
  });

  it("requires the primary department to be in the list with 422", async () => {
    const missing = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [cardiology] });
    const outside = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [cardiology], primaryDepartmentId: neurology });

    expect(missing.status).toBe(422);
    expect(outside.status).toBe(422);
  });

  it("returns 404 for another hospital's department and keeps the old list", async () => {
    await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [cardiology], primaryDepartmentId: cardiology });
    const res = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [oncologyOfB], primaryDepartmentId: oncologyOfB });

    expect(res.status).toBe(404);
    expect(await prisma.doctorDepartment.count({ where: { doctorId } })).toBe(1);
  });

  it("rejects an inactive department with 409", async () => {
    await prisma.department.update({ where: { id: cardiology }, data: { active: false } });
    const res = await api
      .put(`${doctorsOf(hospitalA)}/${doctorId}/departments`)
      .send({ departmentIds: [cardiology], primaryDepartmentId: cardiology });

    expect(res.status).toBe(409);
  });
});

describe("DELETE /hospitals/:hospitalId/doctors/:id", () => {
  it("deactivates instead of deleting", async () => {
    const created = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    const res = await api.delete(`${doctorsOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(await prisma.doctor.count()).toBe(1);
  });

  it("is also deactivated when the staff member is deactivated", async () => {
    const created = await createDoctor(hospitalA, { ...profile, employeeId: employeeA1 });
    await api.delete(`/api/v1/hospitals/${hospitalA}/staff/${employeeA1}`);

    const res = await api.get(`${doctorsOf(hospitalA)}/${created.body.id}`);
    expect(res.body.active).toBe(false);
  });
});

describe("permissions", () => {
  it("lets a nurse read doctors but not create them", async () => {
    const nurse = request.agent(app).set("Authorization", await authHeaderFor([hospitalA], "nurse"));

    expect((await nurse.get(doctorsOf(hospitalA))).status).toBe(200);
    const res = await nurse.post(doctorsOf(hospitalA)).send({ ...profile, employeeId: employeeA1 });
    expect(res.status).toBe(403);
  });
});
