import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const base = (hospitalId: number) => `/api/v1/hospitals/${hospitalId}`;

let api: ReturnType<typeof request.agent>;
let hospitalA: number;
let hospitalB: number;

const nurse = {
  fullName: "Asha Patel",
  employeeCode: "EMP-001",
  designation: "Staff Nurse",
  joinedOn: "2026-01-15",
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
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("recording", () => {
  it("records who created staff, without the password", async () => {
    const res = await api.post(`${base(hospitalA)}/staff`).send({
      ...nurse,
      login: { email: "asha@example.test", password: "synthetic-pass-1" },
    });

    const events = await api.get(`${base(hospitalA)}/audit-events`);
    expect(events.status).toBe(200);
    expect(events.body.data).toHaveLength(1);
    expect(events.body.data[0]).toMatchObject({
      action: "staff.create",
      resourceType: "staff",
      resourceId: String(res.body.id),
      details: { employeeCode: "EMP-001", withLogin: true, roleIds: [] },
      actorUser: { email: expect.stringMatching(/^tester\d+@example\.test$/) },
    });
    expect(JSON.stringify(events.body)).not.toContain("synthetic-pass-1");
  });

  it("records updates, deactivation and permission changes", async () => {
    const staff = await api.post(`${base(hospitalA)}/staff`).send(nurse);
    await api.patch(`${base(hospitalA)}/staff/${staff.body.id}`).send({ designation: "Senior Nurse" });
    await api.delete(`${base(hospitalA)}/staff/${staff.body.id}`);
    const role = await api
      .post(`${base(hospitalA)}/roles`)
      .send({ key: "ward_clerk", name: "Ward Clerk", permissions: [] });
    await api
      .put(`${base(hospitalA)}/roles/${role.body.id}/permissions`)
      .send({ permissions: ["staff:read"] });

    const events = await api.get(`${base(hospitalA)}/audit-events`);
    expect(events.body.data.map((e: { action: string }) => e.action)).toEqual([
      "role.set_permissions",
      "role.create",
      "staff.deactivate",
      "staff.update",
      "staff.create",
    ]);
    expect(events.body.data[3].details).toEqual({ fields: ["designation"] });
  });

  it("records nothing when the change is rejected", async () => {
    await api.post(`${base(hospitalA)}/staff`).send(nurse);
    const duplicate = await api.post(`${base(hospitalA)}/staff`).send(nurse);

    expect(duplicate.status).toBe(409);
    expect(await prisma.auditEvent.count()).toBe(1);
  });
});

describe("GET /hospitals/:hospitalId/audit-events", () => {
  beforeEach(async () => {
    const staff = await api.post(`${base(hospitalA)}/staff`).send(nurse);
    await api.patch(`${base(hospitalA)}/staff/${staff.body.id}`).send({ designation: "Senior Nurse" });
    await api.post(`${base(hospitalB)}/staff`).send(nurse);
  });

  it("shows only this hospital's events", async () => {
    const res = await api.get(`${base(hospitalA)}/audit-events`);

    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((e: { hospitalId: number }) => e.hospitalId === hospitalA)).toBe(true);
  });

  it("filters by action, resource and paginates", async () => {
    const byAction = await api.get(`${base(hospitalA)}/audit-events?action=staff.update`);
    const byResource = await api.get(`${base(hospitalA)}/audit-events?resourceType=staff&resourceId=1`);
    const page = await api.get(`${base(hospitalA)}/audit-events?page=2&pageSize=1`);

    expect(byAction.body.data.map((e: { action: string }) => e.action)).toEqual(["staff.update"]);
    expect(byResource.body.meta.total).toBe(2);
    expect(page.body.data[0].action).toBe("staff.create");
  });

  it("needs audit:read (403 for a nurse)", async () => {
    const nurseApi = request
      .agent(app)
      .set("Authorization", await authHeaderFor([hospitalA], "nurse"));

    expect((await nurseApi.get(`${base(hospitalA)}/audit-events`)).status).toBe(403);
  });
});
