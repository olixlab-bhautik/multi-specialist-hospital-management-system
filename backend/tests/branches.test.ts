import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const branchesOf = (hospitalId: number | string) => `/api/v1/hospitals/${hospitalId}/branches`;
const mainBranch = { name: "Main Campus", code: "main" };

async function createBranch(hospitalId: number, body: object = mainBranch) {
  return request(app).post(branchesOf(hospitalId)).send(body);
}

let hospitalA: number;
let hospitalB: number;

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
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals/:hospitalId/branches", () => {
  it("creates a branch inside the hospital", async () => {
    const res = await createBranch(hospitalA, { ...mainBranch, phone: "+91-20-5550101" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hospitalId: hospitalA,
      name: "Main Campus",
      code: "MAIN",
      phone: "+91-20-5550101",
      active: true,
    });
  });

  it("rejects invalid input with 422", async () => {
    const res = await createBranch(hospitalA, { name: "", code: "bad code" });

    expect(res.status).toBe(422);
  });

  it("rejects a duplicate code in the same hospital with 409", async () => {
    await createBranch(hospitalA);
    const res = await createBranch(hospitalA, { name: "Another", code: "MAIN" });

    expect(res.status).toBe(409);
  });

  it("allows the same code in a different hospital", async () => {
    await createBranch(hospitalA);
    const res = await createBranch(hospitalB);

    expect(res.status).toBe(201);
  });

  it("returns 404 for a missing hospital", async () => {
    const res = await createBranch(999);

    expect(res.status).toBe(404);
  });

  it("returns 422 for a non-numeric hospital id", async () => {
    const res = await request(app).post(branchesOf("abc")).send(mainBranch);

    expect(res.status).toBe(422);
  });

  it("rejects adding a branch to an inactive hospital with 409", async () => {
    await prisma.hospital.update({ where: { id: hospitalA }, data: { active: false } });
    const res = await createBranch(hospitalA);

    expect(res.status).toBe(409);
  });
});

describe("GET /hospitals/:hospitalId/branches", () => {
  beforeEach(async () => {
    await createBranch(hospitalA);
    await createBranch(hospitalA, { name: "East Wing", code: "EAST" });
    await createBranch(hospitalB, { name: "Other Hospital Branch", code: "OHB" });
  });

  it("lists only this hospital's branches, sorted by name", async () => {
    const res = await request(app).get(branchesOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.data.map((b: { code: string }) => b.code)).toEqual(["EAST", "MAIN"]);
    expect(res.body.meta.total).toBe(2);
  });

  it("searches and filters", async () => {
    await request(app).delete(`${branchesOf(hospitalA)}/2`);

    const search = await request(app).get(`${branchesOf(hospitalA)}?search=campus`);
    expect(search.body.data.map((b: { code: string }) => b.code)).toEqual(["MAIN"]);

    const inactive = await request(app).get(`${branchesOf(hospitalA)}?active=false`);
    expect(inactive.body.data.map((b: { code: string }) => b.code)).toEqual(["EAST"]);
  });

  it("returns 404 for a missing hospital", async () => {
    const res = await request(app).get(branchesOf(999));

    expect(res.status).toBe(404);
  });
});

describe("cross-hospital isolation", () => {
  let branchOfB: number;

  beforeEach(async () => {
    await createBranch(hospitalA);
    const res = await createBranch(hospitalB);
    branchOfB = res.body.id;
  });

  it("hides another hospital's branch on read", async () => {
    const res = await request(app).get(`${branchesOf(hospitalA)}/${branchOfB}`);

    expect(res.status).toBe(404);
  });

  it("refuses to update another hospital's branch", async () => {
    const res = await request(app)
      .patch(`${branchesOf(hospitalA)}/${branchOfB}`)
      .send({ name: "Hijacked" });

    expect(res.status).toBe(404);
    const stored = await prisma.branch.findUniqueOrThrow({ where: { id: branchOfB } });
    expect(stored.name).toBe("Main Campus");
  });

  it("refuses to deactivate another hospital's branch", async () => {
    const res = await request(app).delete(`${branchesOf(hospitalA)}/${branchOfB}`);

    expect(res.status).toBe(404);
  });
});

describe("GET /hospitals/:hospitalId/branches/:id", () => {
  it("returns one branch", async () => {
    await createBranch(hospitalA);
    const res = await request(app).get(`${branchesOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("MAIN");
  });

  it("returns 404 when missing", async () => {
    const res = await request(app).get(`${branchesOf(hospitalA)}/999`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/branches/:id", () => {
  beforeEach(async () => {
    await createBranch(hospitalA);
    await createBranch(hospitalA, { name: "East Wing", code: "EAST" });
  });

  it("updates given fields only", async () => {
    const res = await request(app)
      .patch(`${branchesOf(hospitalA)}/1`)
      .send({ address: "1 Synthetic Road" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ address: "1 Synthetic Road", name: "Main Campus" });
  });

  it("rejects a code used by another branch of the hospital with 409", async () => {
    const res = await request(app).patch(`${branchesOf(hospitalA)}/1`).send({ code: "east" });

    expect(res.status).toBe(409);
  });

  it("rejects an empty body with 422", async () => {
    const res = await request(app).patch(`${branchesOf(hospitalA)}/1`).send({});

    expect(res.status).toBe(422);
  });

  it("reactivates a branch", async () => {
    await request(app).delete(`${branchesOf(hospitalA)}/1`);
    const res = await request(app).patch(`${branchesOf(hospitalA)}/1`).send({ active: true });

    expect(res.body.active).toBe(true);
  });
});

describe("DELETE /hospitals/:hospitalId/branches/:id", () => {
  beforeEach(async () => {
    await createBranch(hospitalA);
  });

  it("deactivates instead of deleting", async () => {
    const res = await request(app).delete(`${branchesOf(hospitalA)}/1`);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(await prisma.branch.count()).toBe(1);
  });

  it("refuses with 409 while the branch has active departments", async () => {
    await prisma.department.create({
      data: { hospitalId: hospitalA, branchId: 1, name: "Cardiology", code: "CARD" },
    });

    const viaDelete = await request(app).delete(`${branchesOf(hospitalA)}/1`);
    expect(viaDelete.status).toBe(409);

    const viaPatch = await request(app).patch(`${branchesOf(hospitalA)}/1`).send({ active: false });
    expect(viaPatch.status).toBe(409);
  });

  it("allows deactivation once its departments are inactive", async () => {
    await prisma.department.create({
      data: { hospitalId: hospitalA, branchId: 1, name: "Cardiology", code: "CARD", active: false },
    });

    const res = await request(app).delete(`${branchesOf(hospitalA)}/1`);
    expect(res.status).toBe(200);
  });
});
