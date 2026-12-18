import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const departmentsOf = (hospitalId: number | string) =>
  `/api/v1/hospitals/${hospitalId}/departments`;

let hospitalA: number;
let hospitalB: number;
let branchA1: number;
let branchA2: number;
let branchB1: number;

async function createDepartment(hospitalId: number, body: object) {
  return request(app).post(departmentsOf(hospitalId)).send(body);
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

  const a1 = await prisma.branch.create({
    data: { hospitalId: hospitalA, name: "Main Campus", code: "MAIN" },
  });
  const a2 = await prisma.branch.create({
    data: { hospitalId: hospitalA, name: "East Wing", code: "EAST" },
  });
  const b1 = await prisma.branch.create({
    data: { hospitalId: hospitalB, name: "Main Campus", code: "MAIN" },
  });
  branchA1 = a1.id;
  branchA2 = a2.id;
  branchB1 = b1.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals/:hospitalId/departments", () => {
  it("creates a department in a branch and returns the branch summary", async () => {
    const res = await createDepartment(hospitalA, {
      branchId: branchA1,
      name: " Cardiology ",
      code: "card",
      description: "Heart care",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hospitalId: hospitalA,
      branchId: branchA1,
      name: "Cardiology",
      code: "CARD",
      description: "Heart care",
      active: true,
      branch: { id: branchA1, name: "Main Campus", code: "MAIN" },
    });
  });

  it("rejects invalid input with 422", async () => {
    const res = await createDepartment(hospitalA, { branchId: "x", name: "C", code: "bad code" });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["branchId", "name", "code"]));
  });

  it("returns 404 for a branch of another hospital", async () => {
    const res = await createDepartment(hospitalA, {
      branchId: branchB1,
      name: "Cardiology",
      code: "CARD",
    });

    expect(res.status).toBe(404);
  });

  it("returns 404 for a missing branch", async () => {
    const res = await createDepartment(hospitalA, { branchId: 999, name: "Cardiology", code: "CARD" });

    expect(res.status).toBe(404);
  });

  it("rejects a department in an inactive branch with 409", async () => {
    await prisma.branch.update({ where: { id: branchA1 }, data: { active: false } });
    const res = await createDepartment(hospitalA, {
      branchId: branchA1,
      name: "Cardiology",
      code: "CARD",
    });

    expect(res.status).toBe(409);
  });

  it("rejects a duplicate name in the same branch, ignoring case, with 409", async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalA, {
      branchId: branchA1,
      name: "cardiology",
      code: "CARD2",
    });

    expect(res.status).toBe(409);
  });

  it("rejects a duplicate code in the same branch with 409", async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalA, {
      branchId: branchA1,
      name: "Cardiac Surgery",
      code: "card",
    });

    expect(res.status).toBe(409);
  });

  it("allows the same name and code in a different branch", async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalA, {
      branchId: branchA2,
      name: "Cardiology",
      code: "CARD",
    });

    expect(res.status).toBe(201);
  });
});

describe("GET /hospitals/:hospitalId/departments", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    await createDepartment(hospitalA, { branchId: branchA1, name: "Neurology", code: "NEURO" });
    await createDepartment(hospitalA, { branchId: branchA2, name: "Cardiology", code: "CARD" });
    await createDepartment(hospitalB, { branchId: branchB1, name: "Oncology", code: "ONC" });
  });

  it("lists only this hospital's departments", async () => {
    const res = await request(app).get(departmentsOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data.every((d: { hospitalId: number }) => d.hospitalId === hospitalA)).toBe(
      true,
    );
  });

  it("filters by branch", async () => {
    const res = await request(app).get(`${departmentsOf(hospitalA)}?branchId=${branchA1}`);

    expect(res.body.data.map((d: { code: string }) => d.code)).toEqual(["CARD", "NEURO"]);
  });

  it("returns 404 when filtering by another hospital's branch", async () => {
    const res = await request(app).get(`${departmentsOf(hospitalA)}?branchId=${branchB1}`);

    expect(res.status).toBe(404);
  });

  it("searches and filters by active flag", async () => {
    const search = await request(app).get(`${departmentsOf(hospitalA)}?search=neuro`);
    expect(search.body.data.map((d: { code: string }) => d.code)).toEqual(["NEURO"]);

    await request(app).delete(`${departmentsOf(hospitalA)}/2`);
    const inactive = await request(app).get(`${departmentsOf(hospitalA)}?active=false`);
    expect(inactive.body.data.map((d: { code: string }) => d.code)).toEqual(["NEURO"]);
  });

  it("returns 404 for a missing hospital", async () => {
    const res = await request(app).get(departmentsOf(999));

    expect(res.status).toBe(404);
  });
});

describe("GET /hospitals/:hospitalId/departments/:id", () => {
  let departmentOfB: number;

  beforeEach(async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    const res = await createDepartment(hospitalB, {
      branchId: branchB1,
      name: "Oncology",
      code: "ONC",
    });
    departmentOfB = res.body.id;
  });

  it("returns one department", async () => {
    const res = await request(app).get(`${departmentsOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("CARD");
  });

  it("hides another hospital's department with 404", async () => {
    const res = await request(app).get(`${departmentsOf(hospitalA)}/${departmentOfB}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 when missing", async () => {
    const res = await request(app).get(`${departmentsOf(hospitalA)}/999`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/departments/:id", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
    await createDepartment(hospitalA, { branchId: branchA1, name: "Neurology", code: "NEURO" });
  });

  it("updates given fields only", async () => {
    const res = await request(app)
      .patch(`${departmentsOf(hospitalA)}/1`)
      .send({ description: "Heart and vascular care" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ description: "Heart and vascular care", name: "Cardiology" });
  });

  it("allows changing the case of its own name", async () => {
    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({ name: "CARDIOLOGY" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("CARDIOLOGY");
  });

  it("rejects a name used by another department of the branch with 409", async () => {
    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({ name: "neurology" });

    expect(res.status).toBe(409);
  });

  it("rejects a code used by another department of the branch with 409", async () => {
    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({ code: "neuro" });

    expect(res.status).toBe(409);
  });

  it("refuses to move a department to another branch with 422", async () => {
    const res = await request(app)
      .patch(`${departmentsOf(hospitalA)}/1`)
      .send({ branchId: branchA2 });

    expect(res.status).toBe(422);
  });

  it("rejects an empty body with 422", async () => {
    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({});

    expect(res.status).toBe(422);
  });

  it("refuses to reactivate while the branch is inactive with 409", async () => {
    await request(app).delete(`${departmentsOf(hospitalA)}/1`);
    await prisma.branch.update({ where: { id: branchA1 }, data: { active: false } });

    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({ active: true });

    expect(res.status).toBe(409);
  });

  it("reactivates when the branch is active", async () => {
    await request(app).delete(`${departmentsOf(hospitalA)}/1`);
    const res = await request(app).patch(`${departmentsOf(hospitalA)}/1`).send({ active: true });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(true);
  });
});

describe("DELETE /hospitals/:hospitalId/departments/:id", () => {
  beforeEach(async () => {
    await createDepartment(hospitalA, { branchId: branchA1, name: "Cardiology", code: "CARD" });
  });

  it("deactivates instead of deleting", async () => {
    const res = await request(app).delete(`${departmentsOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(await prisma.department.count()).toBe(1);
  });

  it("returns 404 for another hospital's department", async () => {
    const res = await request(app).delete(`${departmentsOf(hospitalB)}/1`);

    expect(res.status).toBe(404);
  });

  it("lets the branch be deactivated once its departments are inactive", async () => {
    const blocked = await request(app).delete(`/api/v1/hospitals/${hospitalA}/branches/${branchA1}`);
    expect(blocked.status).toBe(409);

    await request(app).delete(`${departmentsOf(hospitalA)}/1`);

    const allowed = await request(app).delete(`/api/v1/hospitals/${hospitalA}/branches/${branchA1}`);
    expect(allowed.status).toBe(200);
  });
});
