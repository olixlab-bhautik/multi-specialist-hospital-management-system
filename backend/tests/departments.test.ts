import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const departmentsOf = (hospitalId: number | string) =>
  `/api/v1/hospitals/${hospitalId}/departments`;

let api: ReturnType<typeof request.agent>;
let hospitalA: number;
let hospitalB: number;

async function createDepartment(hospitalId: number, body: object) {
  return api.post(departmentsOf(hospitalId)).send(body);
}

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
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals/:hospitalId/departments", () => {
  it("creates a department in the hospital", async () => {
    const res = await createDepartment(hospitalA, {
      name: " Cardiology ",
      code: "card",
      description: "Heart care",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hospitalId: hospitalA,
      name: "Cardiology",
      code: "CARD",
      description: "Heart care",
      active: true,
    });
    expect(res.body).not.toHaveProperty("branchId");
  });

  it("rejects invalid input with 422", async () => {
    const res = await createDepartment(hospitalA, { name: "C", code: "bad code" });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["name", "code"]));
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await createDepartment(999, { name: "Cardiology", code: "CARD" });

    expect(res.status).toBe(403);
  });

  it("rejects a department in an inactive hospital with 409", async () => {
    await prisma.hospital.update({ where: { id: hospitalA }, data: { active: false } });
    const res = await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });

    expect(res.status).toBe(409);
  });

  it("rejects a duplicate name in the same hospital, ignoring case, with 409", async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalA, { name: "cardiology", code: "CARD2" });

    expect(res.status).toBe(409);
  });

  it("rejects a duplicate code in the same hospital with 409", async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalA, { name: "Cardiac Surgery", code: "card" });

    expect(res.status).toBe(409);
  });

  it("allows the same name and code in a different hospital", async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalB, { name: "Cardiology", code: "CARD" });

    expect(res.status).toBe(201);
  });
});

describe("GET /hospitals/:hospitalId/departments", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    await createDepartment(hospitalA, { name: "Neurology", code: "NEURO" });
    await createDepartment(hospitalA, { name: "Pediatrics", code: "PED" });
    await createDepartment(hospitalB, { name: "Oncology", code: "ONC" });
  });

  it("lists only this hospital's departments", async () => {
    const res = await api.get(departmentsOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data.every((d: { hospitalId: number }) => d.hospitalId === hospitalA)).toBe(
      true,
    );
  });

  it("searches and filters by active flag", async () => {
    const search = await api.get(`${departmentsOf(hospitalA)}?search=neuro`);
    expect(search.body.data.map((d: { code: string }) => d.code)).toEqual(["NEURO"]);

    await api.delete(`${departmentsOf(hospitalA)}/2`);
    const inactive = await api.get(`${departmentsOf(hospitalA)}?active=false`);
    expect(inactive.body.data.map((d: { code: string }) => d.code)).toEqual(["NEURO"]);
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await api.get(departmentsOf(999));

    expect(res.status).toBe(403);
  });
});

describe("GET /hospitals/:hospitalId/departments/:id", () => {
  let departmentOfB: number;

  beforeEach(async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalB, { name: "Oncology", code: "ONC" });
    departmentOfB = res.body.id;
  });

  it("returns one department", async () => {
    const res = await api.get(`${departmentsOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("CARD");
  });

  it("hides another hospital's department with 404", async () => {
    const res = await api.get(`${departmentsOf(hospitalA)}/${departmentOfB}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 when missing", async () => {
    const res = await api.get(`${departmentsOf(hospitalA)}/999`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/departments/:id", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
    await createDepartment(hospitalA, { name: "Neurology", code: "NEURO" });
  });

  it("updates given fields only", async () => {
    const res = await api
      .patch(`${departmentsOf(hospitalA)}/1`)
      .send({ description: "Heart and vascular care" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ description: "Heart and vascular care", name: "Cardiology" });
  });

  it("allows changing the case of its own name", async () => {
    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({ name: "CARDIOLOGY" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("CARDIOLOGY");
  });

  it("rejects a name used by another department of the hospital with 409", async () => {
    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({ name: "neurology" });

    expect(res.status).toBe(409);
  });

  it("rejects a code used by another department of the hospital with 409", async () => {
    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({ code: "neuro" });

    expect(res.status).toBe(409);
  });

  it("rejects unknown fields such as hospitalId with 422", async () => {
    const res = await api
      .patch(`${departmentsOf(hospitalA)}/1`)
      .send({ hospitalId: hospitalB });

    expect(res.status).toBe(422);
  });

  it("rejects an empty body with 422", async () => {
    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({});

    expect(res.status).toBe(422);
  });

  it("refuses to reactivate while the hospital is inactive with 409", async () => {
    await api.delete(`${departmentsOf(hospitalA)}/1`);
    await prisma.hospital.update({ where: { id: hospitalA }, data: { active: false } });

    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({ active: true });

    expect(res.status).toBe(409);
  });

  it("reactivates when the hospital is active", async () => {
    await api.delete(`${departmentsOf(hospitalA)}/1`);
    const res = await api.patch(`${departmentsOf(hospitalA)}/1`).send({ active: true });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(true);
  });
});

describe("DELETE /hospitals/:hospitalId/departments/:id", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { name: "Cardiology", code: "CARD" });
  });

  it("deactivates instead of deleting", async () => {
    const res = await api.delete(`${departmentsOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(await prisma.department.count()).toBe(1);
  });

  it("returns 404 for another hospital's department", async () => {
    const res = await api.delete(`${departmentsOf(hospitalB)}/1`);

    expect(res.status).toBe(404);
  });
});
