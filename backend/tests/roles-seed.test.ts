import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { DEFAULT_ROLES, PERMISSIONS } from "../src/modules/roles/role.defaults.js";
import { ensureDefaultRoles, syncPermissions } from "../src/modules/roles/role.service.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();
let api: ReturnType<typeof request.agent>;

async function rolesOf(hospitalId: number) {
  return prisma.role.findMany({
    where: { hospitalId },
    orderBy: { key: "asc" },
    select: {
      key: true,
      name: true,
      isSystem: true,
      permissions: { select: { permission: { select: { key: true } } } },
    },
  });
}

async function createHospitalDirectly(code: string) {
  return prisma.hospital.create({ data: { name: `Hospital ${code}`, code, timezone: "Asia/Kolkata" } });
}

beforeEach(async () => {
  await resetDatabase();
  api = request.agent(app).set("Authorization", await authHeaderFor([]));
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("syncPermissions", () => {
  it("inserts the permission catalogue and is safe to repeat", async () => {
    await syncPermissions(prisma);
    await syncPermissions(prisma);

    const keys = (await prisma.permission.findMany({ select: { key: true } })).map((p) => p.key);
    expect(keys.sort()).toEqual(PERMISSIONS.map((p) => p.key).sort());
  });
});

describe("POST /hospitals creates default roles", () => {
  it("copies every default role with its permissions into the new hospital", async () => {
    const res = await api
      .post("/api/v1/hospitals")
      .send({ name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" });
    expect(res.status).toBe(201);

    const roles = await rolesOf(res.body.id);
    expect(roles.map((r) => r.key)).toEqual(DEFAULT_ROLES.map((r) => r.key).sort());

    for (const template of DEFAULT_ROLES) {
      const role = roles.find((r) => r.key === template.key);
      const permissionKeys = role?.permissions.map((rp) => rp.permission.key).sort();
      expect(permissionKeys).toEqual([...template.permissions].sort());
    }
  });

  it("marks only hospital_admin as a system role with every permission", async () => {
    const res = await api
      .post("/api/v1/hospitals")
      .send({ name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" });

    const roles = await rolesOf(res.body.id);
    const systemRoles = roles.filter((r) => r.isSystem);
    expect(systemRoles.map((r) => r.key)).toEqual(["hospital_admin"]);
    expect(systemRoles[0]?.permissions).toHaveLength(PERMISSIONS.length);
  });

  it("gives each hospital its own copy of the roles", async () => {
    const a = await api
      .post("/api/v1/hospitals")
      .send({ name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" });
    const b = await api
      .post("/api/v1/hospitals")
      .send({ name: "Green Valley Hospital", code: "GVH", timezone: "Asia/Kolkata" });

    expect(await prisma.role.count({ where: { hospitalId: a.body.id } })).toBe(DEFAULT_ROLES.length);
    expect(await prisma.role.count({ where: { hospitalId: b.body.id } })).toBe(DEFAULT_ROLES.length);
    expect(await prisma.permission.count()).toBe(PERMISSIONS.length);
  });

  it("creates no hospital and no roles when the hospital is rejected", async () => {
    await api
      .post("/api/v1/hospitals")
      .send({ name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" });
    const duplicate = await api
      .post("/api/v1/hospitals")
      .send({ name: "Copy", code: "CCH", timezone: "Asia/Kolkata" });

    expect(duplicate.status).toBe(409);
    expect(await prisma.hospital.count()).toBe(1);
    expect(await prisma.role.count()).toBe(DEFAULT_ROLES.length);
  });
});

describe("ensureDefaultRoles (seed backfill)", () => {
  it("adds default roles to a hospital that has none", async () => {
    const hospital = await createHospitalDirectly("OLD");

    const created = await ensureDefaultRoles(prisma, hospital.id);

    expect(created).toBe(DEFAULT_ROLES.length);
    expect(await prisma.role.count({ where: { hospitalId: hospital.id } })).toBe(DEFAULT_ROLES.length);
  });

  it("creates nothing on a second run", async () => {
    const hospital = await createHospitalDirectly("OLD");
    await ensureDefaultRoles(prisma, hospital.id);

    const createdAgain = await ensureDefaultRoles(prisma, hospital.id);

    expect(createdAgain).toBe(0);
    expect(await prisma.role.count()).toBe(DEFAULT_ROLES.length);
  });

  it("only adds missing roles and leaves a hospital's edited role untouched", async () => {
    const hospital = await createHospitalDirectly("OLD");
    await prisma.role.create({
      data: { hospitalId: hospital.id, key: "doctor", name: "Consultant (renamed)" },
    });

    const created = await ensureDefaultRoles(prisma, hospital.id);

    expect(created).toBe(DEFAULT_ROLES.length - 1);
    const doctor = await prisma.role.findUniqueOrThrow({
      where: { hospitalId_key: { hospitalId: hospital.id, key: "doctor" } },
    });
    expect(doctor.name).toBe("Consultant (renamed)");
  });
});
