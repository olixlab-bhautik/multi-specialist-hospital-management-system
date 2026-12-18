import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { DEFAULT_ROLES, PERMISSIONS } from "../src/modules/roles/role.defaults.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const rolesOf = (hospitalId: number | string) => `/api/v1/hospitals/${hospitalId}/roles`;

let hospitalA: number;
let hospitalB: number;

async function roleIdByKey(hospitalId: number, key: string): Promise<number> {
  const role = await prisma.role.findUniqueOrThrow({
    where: { hospitalId_key: { hospitalId, key } },
    select: { id: true },
  });
  return role.id;
}

async function createRole(hospitalId: number, body: object) {
  return request(app).post(rolesOf(hospitalId)).send(body);
}

const seniorNurse = {
  key: "senior_nurse",
  name: "Senior Nurse",
  permissions: ["staff:read", "departments:read", "staff:read"],
};

beforeEach(async () => {
  await resetDatabase();
  // Created through the API so each hospital gets its default roles.
  const a = await request(app)
    .post("/api/v1/hospitals")
    .send({ name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" });
  const b = await request(app)
    .post("/api/v1/hospitals")
    .send({ name: "Green Valley Hospital", code: "GVH", timezone: "Asia/Kolkata" });
  hospitalA = a.body.id;
  hospitalB = b.body.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /permissions", () => {
  it("returns the fixed permission catalogue", async () => {
    const res = await request(app).get("/api/v1/permissions");

    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { key: string }) => p.key)).toEqual(PERMISSIONS.map((p) => p.key));
  });
});

describe("GET /hospitals/:hospitalId/roles", () => {
  it("lists the hospital's default roles with permissions and member count", async () => {
    const res = await request(app).get(rolesOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(DEFAULT_ROLES.length);
    const admin = res.body.data.find((r: { key: string }) => r.key === "hospital_admin");
    expect(admin).toMatchObject({ isSystem: true, memberCount: 0, hospitalId: hospitalA });
    expect(admin.permissions).toHaveLength(PERMISSIONS.length);
  });

  it("searches by name or key and filters by active flag", async () => {
    const search = await request(app).get(`${rolesOf(hospitalA)}?search=recep`);
    expect(search.body.data.map((r: { key: string }) => r.key)).toEqual(["receptionist"]);

    await request(app).delete(`${rolesOf(hospitalA)}/${await roleIdByKey(hospitalA, "nurse")}`);
    const inactive = await request(app).get(`${rolesOf(hospitalA)}?active=false`);
    expect(inactive.body.data.map((r: { key: string }) => r.key)).toEqual(["nurse"]);
  });

  it("returns 404 for a missing hospital", async () => {
    const res = await request(app).get(rolesOf(999));

    expect(res.status).toBe(404);
  });
});

describe("POST /hospitals/:hospitalId/roles", () => {
  it("creates a custom role with de-duplicated, sorted permissions", async () => {
    const res = await createRole(hospitalA, seniorNurse);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      key: "senior_nurse",
      name: "Senior Nurse",
      isSystem: false,
      active: true,
      permissions: ["departments:read", "staff:read"],
    });
  });

  it("never creates a system role, even if asked", async () => {
    const res = await createRole(hospitalA, { ...seniorNurse, isSystem: true });

    expect(res.status).toBe(201);
    expect(res.body.isSystem).toBe(false);
  });

  it("allows a role with no permissions", async () => {
    const res = await createRole(hospitalA, { key: "visitor", name: "Visitor" });

    expect(res.status).toBe(201);
    expect(res.body.permissions).toEqual([]);
  });

  it("rejects a badly formatted key with 422", async () => {
    const res = await createRole(hospitalA, { ...seniorNurse, key: "Senior Nurse" });

    expect(res.status).toBe(422);
  });

  it("rejects an unknown permission with 422", async () => {
    const res = await createRole(hospitalA, { ...seniorNurse, permissions: ["patients:delete"] });

    expect(res.status).toBe(422);
  });

  it("rejects a key already used in the hospital with 409", async () => {
    const res = await createRole(hospitalA, { ...seniorNurse, key: "doctor" });

    expect(res.status).toBe(409);
  });

  it("allows the same custom key in another hospital", async () => {
    await createRole(hospitalA, seniorNurse);
    const res = await createRole(hospitalB, seniorNurse);

    expect(res.status).toBe(201);
  });

  it("rejects roles for an inactive hospital with 409", async () => {
    await prisma.hospital.update({ where: { id: hospitalA }, data: { active: false } });
    const res = await createRole(hospitalA, seniorNurse);

    expect(res.status).toBe(409);
  });
});

describe("GET /hospitals/:hospitalId/roles/:id", () => {
  it("returns one role", async () => {
    const id = await roleIdByKey(hospitalA, "doctor");
    const res = await request(app).get(`${rolesOf(hospitalA)}/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.key).toBe("doctor");
  });

  it("hides another hospital's role with 404", async () => {
    const otherId = await roleIdByKey(hospitalB, "doctor");
    const res = await request(app).get(`${rolesOf(hospitalA)}/${otherId}`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/roles/:id", () => {
  it("renames a role", async () => {
    const id = await roleIdByKey(hospitalA, "doctor");
    const res = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({ name: "Consultant" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Consultant");
  });

  it("allows renaming the system role", async () => {
    const id = await roleIdByKey(hospitalA, "hospital_admin");
    const res = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({ name: "Administrator" });

    expect(res.status).toBe(200);
  });

  it("refuses to deactivate the system role with 409", async () => {
    const id = await roleIdByKey(hospitalA, "hospital_admin");
    const res = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({ active: false });

    expect(res.status).toBe(409);
  });

  it("rejects changing the key with 422", async () => {
    const id = await roleIdByKey(hospitalA, "doctor");
    const res = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({ key: "physician" });

    expect(res.status).toBe(422);
  });

  it("rejects an empty body with 422", async () => {
    const id = await roleIdByKey(hospitalA, "doctor");
    const res = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({});

    expect(res.status).toBe(422);
  });
});

describe("PUT /hospitals/:hospitalId/roles/:id/permissions", () => {
  it("replaces the whole permission set", async () => {
    const id = await roleIdByKey(hospitalA, "nurse");
    const res = await request(app)
      .put(`${rolesOf(hospitalA)}/${id}/permissions`)
      .send({ permissions: ["staff:read", "doctors:read"] });

    expect(res.status).toBe(200);
    expect(res.body.permissions).toEqual(["doctors:read", "staff:read"]);
  });

  it("can remove every permission", async () => {
    const id = await roleIdByKey(hospitalA, "nurse");
    const res = await request(app).put(`${rolesOf(hospitalA)}/${id}/permissions`).send({ permissions: [] });

    expect(res.body.permissions).toEqual([]);
  });

  it("does not touch the same role in another hospital", async () => {
    const id = await roleIdByKey(hospitalA, "nurse");
    await request(app).put(`${rolesOf(hospitalA)}/${id}/permissions`).send({ permissions: [] });

    const otherId = await roleIdByKey(hospitalB, "nurse");
    const other = await request(app).get(`${rolesOf(hospitalB)}/${otherId}`);
    expect(other.body.permissions.length).toBeGreaterThan(0);
  });

  it("refuses to change the system role's permissions with 409", async () => {
    const id = await roleIdByKey(hospitalA, "hospital_admin");
    const res = await request(app)
      .put(`${rolesOf(hospitalA)}/${id}/permissions`)
      .send({ permissions: ["staff:read"] });

    expect(res.status).toBe(409);
    const unchanged = await request(app).get(`${rolesOf(hospitalA)}/${id}`);
    expect(unchanged.body.permissions).toHaveLength(PERMISSIONS.length);
  });

  it("rejects an unknown permission with 422", async () => {
    const id = await roleIdByKey(hospitalA, "nurse");
    const res = await request(app)
      .put(`${rolesOf(hospitalA)}/${id}/permissions`)
      .send({ permissions: ["everything"] });

    expect(res.status).toBe(422);
  });

  it("returns 404 for another hospital's role", async () => {
    const otherId = await roleIdByKey(hospitalB, "nurse");
    const res = await request(app)
      .put(`${rolesOf(hospitalA)}/${otherId}/permissions`)
      .send({ permissions: [] });

    expect(res.status).toBe(404);
  });
});

describe("DELETE /hospitals/:hospitalId/roles/:id", () => {
  it("deactivates a custom role and allows reactivation", async () => {
    const id = await roleIdByKey(hospitalA, "accountant");

    const deleted = await request(app).delete(`${rolesOf(hospitalA)}/${id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.active).toBe(false);

    const reactivated = await request(app).patch(`${rolesOf(hospitalA)}/${id}`).send({ active: true });
    expect(reactivated.body.active).toBe(true);
  });

  it("refuses to deactivate the system role with 409", async () => {
    const id = await roleIdByKey(hospitalA, "hospital_admin");
    const res = await request(app).delete(`${rolesOf(hospitalA)}/${id}`);

    expect(res.status).toBe(409);
  });

  it("returns 404 when missing", async () => {
    const res = await request(app).delete(`${rolesOf(hospitalA)}/999`);

    expect(res.status).toBe(404);
  });
});
