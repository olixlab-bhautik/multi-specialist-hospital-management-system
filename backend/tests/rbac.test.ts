import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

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

describe("requireAuth", () => {
  it("answers 401 without a token on every protected area", async () => {
    const paths = [
      "/api/v1/hospitals",
      `/api/v1/hospitals/${hospitalA}`,
      `/api/v1/hospitals/${hospitalA}/departments`,
      `/api/v1/hospitals/${hospitalA}/roles`,
      `/api/v1/hospitals/${hospitalA}/staff`,
      "/api/v1/permissions",
    ];
    for (const path of paths) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
    }
  });

  it("leaves /health and login open", async () => {
    expect((await request(app).get("/health")).status).toBe(200);
    expect((await request(app).post("/api/v1/auth/login").send({})).status).toBe(422);
  });
});

describe("requirePermission", () => {
  it("lets a nurse read departments but not change them or read staff", async () => {
    const nurse = request.agent(app).set("Authorization", await authHeaderFor([hospitalA], "nurse"));

    expect((await nurse.get(`/api/v1/hospitals/${hospitalA}/departments`)).status).toBe(200);
    const create = await nurse
      .post(`/api/v1/hospitals/${hospitalA}/departments`)
      .send({ name: "Cardiology", code: "CARD" });
    expect(create.status).toBe(403);
    expect(create.body.error.code).toBe("FORBIDDEN");
    expect((await nurse.get(`/api/v1/hospitals/${hospitalA}/staff`)).status).toBe(403);
  });

  it("lets a receptionist read staff but not roles", async () => {
    const desk = request
      .agent(app)
      .set("Authorization", await authHeaderFor([hospitalA], "receptionist"));

    expect((await desk.get(`/api/v1/hospitals/${hospitalA}/staff`)).status).toBe(200);
    expect((await desk.get(`/api/v1/hospitals/${hospitalA}/roles`)).status).toBe(403);
  });

  it("blocks an admin of one hospital from another hospital", async () => {
    const adminOfA = request.agent(app).set("Authorization", await authHeaderFor([hospitalA]));

    expect((await adminOfA.get(`/api/v1/hospitals/${hospitalA}/departments`)).status).toBe(200);
    expect((await adminOfA.get(`/api/v1/hospitals/${hospitalB}/departments`)).status).toBe(403);
    expect((await adminOfA.get(`/api/v1/hospitals/${hospitalB}`)).status).toBe(403);
  });

  it("applies membership, role and user deactivation at once, without a new token", async () => {
    const header = await authHeaderFor([hospitalA]);
    const admin = request.agent(app).set("Authorization", header);
    const path = `/api/v1/hospitals/${hospitalA}/departments`;
    expect((await admin.get(path)).status).toBe(200);

    await prisma.membership.updateMany({ data: { active: false } });
    expect((await admin.get(path)).status).toBe(403);
    await prisma.membership.updateMany({ data: { active: true } });

    await prisma.role.updateMany({ where: { key: "hospital_admin" }, data: { active: false } });
    expect((await admin.get(path)).status).toBe(403);
    await prisma.role.updateMany({ where: { key: "hospital_admin" }, data: { active: true } });

    await prisma.user.updateMany({ data: { active: false } });
    expect((await admin.get(path)).status).toBe(401);
  });

  it("follows role permission changes at once", async () => {
    const nurse = request.agent(app).set("Authorization", await authHeaderFor([hospitalA], "nurse"));
    const path = `/api/v1/hospitals/${hospitalA}/departments`;
    expect((await nurse.get(path)).status).toBe(200);

    await prisma.rolePermission.deleteMany({
      where: { role: { key: "nurse" }, permission: { key: "departments:read" } },
    });
    expect((await nurse.get(path)).status).toBe(403);
  });
});

describe("hospitals and membership", () => {
  it("makes the creator of a hospital its admin and lists only their hospitals", async () => {
    const user = request.agent(app).set("Authorization", await authHeaderFor([]));

    const created = await user
      .post("/api/v1/hospitals")
      .send({ name: "Lake View Hospital", code: "LVH", timezone: "Asia/Kolkata" });
    expect(created.status).toBe(201);

    const list = await user.get("/api/v1/hospitals");
    expect(list.body.data.map((h: { code: string }) => h.code)).toEqual(["LVH"]);

    const roles = await user.get(`/api/v1/hospitals/${created.body.id}/roles?search=hospital_admin`);
    expect(roles.body.data[0].memberCount).toBe(1);
  });
});
