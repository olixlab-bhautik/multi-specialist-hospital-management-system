import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const api = request(createApp());
const profile = { fullName: "Mira Sample", dateOfBirth: "1999-05-20", phone: "+91 (555) 123-4567" };

let hospital: number;
let other: number;
let base: string;
let author: string;
let admin: string;
let authorId: number;

beforeEach(async () => {
  await resetDatabase();
  const makeHospital = (code: string) =>
    prisma.hospital.create({
      data: { code, name: code, timezone: "Asia/Kolkata" },
    });
  hospital = (await makeHospital("MAIN")).id;
  other = (await makeHospital("OTHER")).id;
  base = `/api/v1/hospitals/${hospital}/patients`;
  author = await authHeaderFor([hospital], "receptionist");
  const { body } = await api.get("/api/v1/auth/me").set("Authorization", author);
  authorId = body.id;
  await prisma.employee.create({
    data: {
      hospitalId: hospital,
      userId: authorId,
      employeeCode: "REC-01",
      fullName: body.fullName,
      designation: "Receptionist",
      joinedOn: new Date("2026-01-01"),
    },
  });
  admin = await authHeaderFor([hospital, other]);
});

afterAll(async () => prisma.$disconnect());

describe("Patient registration", () => {
  it("uses the authenticated registrar, preserves it on edit, and audits without storing personal details", async () => {
    const created = await api.post(base).set("Authorization", author).send(profile).expect(201);
    expect(created.body).toMatchObject({
      patientNumber: "PT-0001",
      fullName: profile.fullName,
      dateOfBirth: profile.dateOfBirth,
      phone: "+915551234567",
      createdBy: { userId: authorId, employeeCode: "REC-01" },
      updatedBy: { userId: authorId },
    });
    const detail = `${base}/${created.body.id}`;
    const edited = await api.patch(detail).set("Authorization", admin).send({ phone: null }).expect(200);
    expect(edited.body).toMatchObject({
      phone: null,
      patientNumber: "PT-0001",
      createdBy: { userId: authorId },
    });
    expect(edited.body.updatedBy.userId).not.toBe(authorId);
    await api.get(detail).set("Authorization", author).expect(200, edited.body);

    const events = await prisma.auditEvent.findMany({
      where: { resourceType: "patient" },
      orderBy: { id: "asc" },
    });
    expect(events.map(({ action, details }) => ({ action, details }))).toEqual([
      { action: "patient.create", details: null },
      { action: "patient.update", details: { fields: ["phone"] } },
    ]);
  });

  it("validates input and treats creator and patient number as server fields", async () => {
    await api
      .post(base)
      .set("Authorization", author)
      .send({ ...profile, createdByUserId: 999 })
      .expect(422);
    await api
      .post(base)
      .set("Authorization", author)
      .send({ ...profile, dateOfBirth: "2099-01-01" })
      .expect(422);
    await api
      .post(base)
      .set("Authorization", author)
      .send({ ...profile, phone: "123" })
      .expect(422);
    const { body } = await api.post(base).set("Authorization", author).send(profile).expect(201);
    await api
      .patch(`${base}/${body.id}`)
      .set("Authorization", author)
      .send({ patientNumber: "ALT" })
      .expect(422);
  });

  it("searches name, number and formatted phone and filters by registrar and the local calendar day", async () => {
    const { body } = await api.post(base).set("Authorization", author).send(profile).expect(201);
    await api
      .post(base)
      .set("Authorization", admin)
      .send({ ...profile, fullName: "Another Sample", phone: null })
      .expect(201);
    await prisma.patient.update({
      where: { id: body.id },
      data: { createdAt: new Date("2026-10-15T21:00:00Z") },
    });
    for (const search of ["mira", "pt-0001", "+91 555 123"]) {
      const result = await api
        .get(base)
        .query({ search, pageSize: 1 })
        .set("Authorization", admin)
        .expect(200);
      expect(result.body.meta.total).toBe(1);
      expect(result.body.data[0].id).toBe(body.id);
    }
    const result = await api
      .get(base)
      .query({
        createdByUserId: authorId,
        registeredFrom: "2026-10-16",
        registeredTo: "2026-10-16",
      })
      .set("Authorization", admin)
      .expect(200);
    expect(result.body.data.map((patient: { id: number }) => patient.id)).toEqual([body.id]);
    const previousDay = await api
      .get(base)
      .query({
        createdByUserId: authorId,
        registeredTo: "2026-10-15",
      })
      .set("Authorization", admin)
      .expect(200);
    expect(previousDay.body.data).toEqual([]);
    const registrars = await api.get(`${base}/registrars`).set("Authorization", author).expect(200);
    expect(registrars.body.data).toHaveLength(2);
    expect(registrars.body.data).toContainEqual(
      expect.objectContaining({ userId: authorId, employeeCode: "REC-01" }),
    );
  });

  it("enforces permissions, hospital boundaries and active hospital writes", async () => {
    const doctor = await authHeaderFor([hospital], "doctor");
    const outsider = await authHeaderFor([other]);
    await api.get(base).expect(401);
    await api.get(base).set("Authorization", doctor).expect(403);
    await api.post(base).set("Authorization", outsider).send(profile).expect(403);
    const { body } = await api.post(base).set("Authorization", author).send(profile).expect(201);
    await api
      .get(`/api/v1/hospitals/${other}/patients/${body.id}`)
      .set("Authorization", admin)
      .expect(404);
    await api
      .patch(`/api/v1/hospitals/${other}/patients/${body.id}`)
      .set("Authorization", admin)
      .send({ phone: null })
      .expect(404);
    await prisma.hospital.update({ where: { id: hospital }, data: { active: false } });
    await api.post(base).set("Authorization", author).send(profile).expect(409);
    await api.patch(`${base}/${body.id}`).set("Authorization", author).send({ phone: null }).expect(409);
  });

  it("assigns unique numbers under concurrent registration and starts a separate sequence per hospital", async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        api.post(base).set("Authorization", author).send(profile).expect(201),
      ),
    );
    expect(results.map((r) => r.body.patientNumber).sort()).toEqual([
      "PT-0001",
      "PT-0002",
      "PT-0003",
      "PT-0004",
    ]);
    const second = await api
      .post(`/api/v1/hospitals/${other}/patients`)
      .set("Authorization", admin)
      .send(profile)
      .expect(201);
    expect(second.body.patientNumber).toBe("PT-0001");
  });
});
