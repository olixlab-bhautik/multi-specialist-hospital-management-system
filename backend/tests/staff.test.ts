import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { ensureDefaultRoles } from "../src/modules/roles/role.service.js";
import { authHeaderFor, createAllPermissionsRole } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();

const staffOf = (hospitalId: number | string) => `/api/v1/hospitals/${hospitalId}/staff`;

let api: ReturnType<typeof request.agent>;
let hospitalA: number;
let hospitalB: number;
let cardiology: number;
let neurology: number;
let oncologyOfB: number;

async function roleId(hospitalId: number, key: string): Promise<number> {
  const role = await prisma.role.findUniqueOrThrow({
    where: { hospitalId_key: { hospitalId, key } },
    select: { id: true },
  });
  return role.id;
}

async function createStaff(hospitalId: number, body: object) {
  return api.post(staffOf(hospitalId)).send(body);
}

const nurse = {
  fullName: "Asha Patel",
  employeeCode: "emp-001",
  designation: "Staff Nurse",
  joinedOn: "2026-01-15",
};

function withLogin(body: object, email: string, roleIds: number[] = []) {
  return { ...body, login: { email, password: "synthetic-pass-1" }, roleIds };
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
  // The caller gets every permission through a non-admin role, so the admin-count rules
  // below only see the admins these tests create.
  for (const hospitalId of [hospitalA, hospitalB]) {
    await ensureDefaultRoles(prisma, hospitalId);
    await createAllPermissionsRole(hospitalId);
  }
  api = request
    .agent(app)
    .set("Authorization", await authHeaderFor([hospitalA, hospitalB], "test_all"));

  const card = await prisma.department.create({
    data: { hospitalId: hospitalA, name: "Cardiology", code: "CARD" },
  });
  const neuro = await prisma.department.create({
    data: { hospitalId: hospitalA, name: "Neurology", code: "NEURO" },
  });
  const onc = await prisma.department.create({
    data: { hospitalId: hospitalB, name: "Oncology", code: "ONC" },
  });
  cardiology = card.id;
  neurology = neuro.id;
  oncologyOfB = onc.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals/:hospitalId/staff", () => {
  it("assigns an available code when omitted and saves it on the employee and audit event", async () => {
    expect((await createStaff(hospitalA, nurse)).status).toBe(201);
    expect((await createStaff(hospitalA, { ...nurse, employeeCode: "EMP-003" })).status).toBe(201);

    const first = await createStaff(hospitalA, { ...nurse, employeeCode: undefined });
    const second = await createStaff(hospitalA, { ...nurse, employeeCode: undefined });

    expect(first.status).toBe(201);
    expect(first.body.employeeCode).toBe("EMP-002");
    expect(second.status).toBe(201);
    expect(second.body.employeeCode).toBe("EMP-004");
    const staff = await prisma.employee.findUniqueOrThrow({ where: { id: first.body.id } });
    expect(staff.employeeCode).toBe("EMP-002");
    const event = await prisma.auditEvent.findFirstOrThrow({
      where: { hospitalId: hospitalA, resourceId: String(first.body.id), action: "staff.create" },
    });
    expect(event.details).toMatchObject({ employeeCode: "EMP-002" });
  });

  it("assigns distinct codes to concurrent staff requests and uses a separate sequence per hospital", async () => {
    const input = { ...nurse, employeeCode: undefined };
    const results = await Promise.all(
      Array.from({ length: 3 }, () => createStaff(hospitalA, input)),
    );

    expect(results.map((res) => res.status)).toEqual([201, 201, 201]);
    expect(results.map((res) => res.body.employeeCode).sort()).toEqual(["EMP-001", "EMP-002", "EMP-003"]);
    const other = await createStaff(hospitalB, input);
    expect(other.status).toBe(201);
    expect(other.body.employeeCode).toBe("EMP-001");
  });

  it("creates staff without a login", async () => {
    const res = await createStaff(hospitalA, { ...nurse, departmentId: cardiology });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hospitalId: hospitalA,
      fullName: "Asha Patel",
      employeeCode: "EMP-001",
      designation: "Staff Nurse",
      joinedOn: "2026-01-15",
      active: true,
      department: { id: cardiology, name: "Cardiology", code: "CARD" },
      login: null,
      roles: [],
    });
    expect(await prisma.user.count({ where: { fullName: "Asha Patel" } })).toBe(0);
  });

  it("creates staff with a login and roles, storing only a bcrypt hash", async () => {
    const nurseRole = await roleId(hospitalA, "nurse");
    const res = await createStaff(
      hospitalA,
      withLogin(nurse, " Asha@Example.TEST ", [nurseRole, nurseRole]),
    );

    expect(res.status).toBe(201);
    expect(res.body.login).toMatchObject({ email: "asha@example.test", active: true });
    expect(res.body.roles).toEqual([{ id: nurseRole, key: "nurse", name: "Nurse" }]);
    expect(JSON.stringify(res.body)).not.toContain("password");

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "asha@example.test" } });
    expect(user.fullName).toBe("Asha Patel");
    expect(user.passwordHash).not.toBe("synthetic-pass-1");
    expect(await bcrypt.compare("synthetic-pass-1", user.passwordHash)).toBe(true);
  });

  it("rejects invalid input with 422", async () => {
    const res = await createStaff(hospitalA, {
      fullName: "A",
      employeeCode: "bad code",
      designation: "Nurse",
      joinedOn: "15-01-2026",
      login: { email: "not-an-email", password: "short" },
    });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(
      expect.arrayContaining(["fullName", "employeeCode", "joinedOn", "login.email", "login.password"]),
    );
  });

  it("rejects a password longer than 72 bytes with 422", async () => {
    const res = await createStaff(hospitalA, {
      ...nurse,
      login: { email: "asha@example.test", password: "é".repeat(37) },
    });

    expect(res.status).toBe(422);
  });

  it("rejects roles without a login with 422", async () => {
    const res = await createStaff(hospitalA, { ...nurse, roleIds: [await roleId(hospitalA, "nurse")] });

    expect(res.status).toBe(422);
    expect(res.body.error.details[0].path).toBe("roleIds");
  });

  it("rejects a duplicate employee code with 409", async () => {
    await createStaff(hospitalA, nurse);
    const res = await createStaff(hospitalA, { ...nurse, fullName: "Ravi Shah", employeeCode: "EMP-001" });

    expect(res.status).toBe(409);
  });

  it("allows the same employee code in another hospital", async () => {
    await createStaff(hospitalA, nurse);
    const res = await createStaff(hospitalB, nurse);

    expect(res.status).toBe(201);
  });

  it("rejects an email that is already registered with 409 and creates nothing", async () => {
    await createStaff(hospitalA, withLogin(nurse, "asha@example.test"));
    const res = await createStaff(
      hospitalA,
      withLogin({ ...nurse, employeeCode: "EMP-002" }, "ASHA@example.test"),
    );

    expect(res.status).toBe(409);
    expect(await prisma.employee.count()).toBe(1);
  });

  it("returns 404 for a department of another hospital", async () => {
    const res = await createStaff(hospitalA, { ...nurse, departmentId: oncologyOfB });

    expect(res.status).toBe(404);
  });

  it("rejects an inactive department with 409", async () => {
    await prisma.department.update({ where: { id: cardiology }, data: { active: false } });
    const res = await createStaff(hospitalA, { ...nurse, departmentId: cardiology });

    expect(res.status).toBe(409);
  });

  it("returns 404 for a role of another hospital and creates nothing", async () => {
    const res = await createStaff(
      hospitalA,
      withLogin(nurse, "asha@example.test", [await roleId(hospitalB, "nurse")]),
    );

    expect(res.status).toBe(404);
    expect(await prisma.employee.count()).toBe(0);
    expect(await prisma.user.count({ where: { email: "asha@example.test" } })).toBe(0);
  });

  it("rejects an inactive role with 409", async () => {
    const nurseRole = await roleId(hospitalA, "nurse");
    await prisma.role.update({ where: { id: nurseRole }, data: { active: false } });
    const res = await createStaff(hospitalA, withLogin(nurse, "asha@example.test", [nurseRole]));

    expect(res.status).toBe(409);
  });

  it("rejects staff in an inactive hospital with 409", async () => {
    await prisma.hospital.update({ where: { id: hospitalA }, data: { active: false } });
    const res = await createStaff(hospitalA, nurse);

    expect(res.status).toBe(409);
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await createStaff(999, nurse);

    expect(res.status).toBe(403);
  });
});

describe("GET /hospitals/:hospitalId/staff", () => {
  beforeEach(async () => {
    await createStaff(hospitalA, { ...nurse, departmentId: cardiology });
    await createStaff(hospitalA, {
      fullName: "Ravi Shah",
      employeeCode: "EMP-002",
      designation: "Receptionist",
      joinedOn: "2026-02-01",
      departmentId: neurology,
    });
    await createStaff(hospitalA, {
      fullName: "Meera Iyer",
      employeeCode: "EMP-003",
      designation: "Accountant",
      joinedOn: "2026-03-01",
    });
    await createStaff(hospitalB, { ...nurse, fullName: "Other Hospital Nurse" });
  });

  it("lists only this hospital's staff, sorted by name", async () => {
    const res = await api.get(staffOf(hospitalA));

    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ total: 3, page: 1, pageSize: 20, totalPages: 1 });
    expect(res.body.data.map((s: { fullName: string }) => s.fullName)).toEqual([
      "Asha Patel",
      "Meera Iyer",
      "Ravi Shah",
    ]);
  });

  it("searches by name, code and designation", async () => {
    const byName = await api.get(`${staffOf(hospitalA)}?search=meera`);
    const byCode = await api.get(`${staffOf(hospitalA)}?search=emp-002`);
    const byDesignation = await api.get(`${staffOf(hospitalA)}?search=nurse`);

    expect(byName.body.data.map((s: { employeeCode: string }) => s.employeeCode)).toEqual(["EMP-003"]);
    expect(byCode.body.data.map((s: { employeeCode: string }) => s.employeeCode)).toEqual(["EMP-002"]);
    expect(byDesignation.body.data.map((s: { employeeCode: string }) => s.employeeCode)).toEqual([
      "EMP-001",
    ]);
  });

  it("filters by department and active flag", async () => {
    const byDepartment = await api.get(`${staffOf(hospitalA)}?departmentId=${neurology}`);
    expect(byDepartment.body.data.map((s: { fullName: string }) => s.fullName)).toEqual(["Ravi Shah"]);

    await api.delete(`${staffOf(hospitalA)}/3`);
    const inactive = await api.get(`${staffOf(hospitalA)}?active=false`);
    expect(inactive.body.data.map((s: { fullName: string }) => s.fullName)).toEqual(["Meera Iyer"]);
  });

  it("returns 404 when filtering by another hospital's department", async () => {
    const res = await api.get(`${staffOf(hospitalA)}?departmentId=${oncologyOfB}`);

    expect(res.status).toBe(404);
  });
});

describe("GET /hospitals/:hospitalId/staff/:id", () => {
  it("returns one staff member", async () => {
    const created = await createStaff(hospitalA, nurse);
    const res = await api.get(`${staffOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.employeeCode).toBe("EMP-001");
  });

  it("hides another hospital's staff with 404", async () => {
    const created = await createStaff(hospitalB, nurse);
    const res = await api.get(`${staffOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 when missing", async () => {
    const res = await api.get(`${staffOf(hospitalA)}/999`);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /hospitals/:hospitalId/staff/:id", () => {
  let staffId: number;

  beforeEach(async () => {
    const res = await createStaff(
      hospitalA,
      withLogin({ ...nurse, departmentId: cardiology }, "asha@example.test"),
    );
    staffId = res.body.id;
    await createStaff(hospitalA, { ...nurse, fullName: "Ravi Shah", employeeCode: "EMP-002" });
  });

  it("updates given fields and keeps the login name in step", async () => {
    const res = await api
      .patch(`${staffOf(hospitalA)}/${staffId}`)
      .send({ fullName: "Asha P. Patel", designation: "Senior Nurse", departmentId: neurology });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      fullName: "Asha P. Patel",
      designation: "Senior Nurse",
      department: { id: neurology },
      joinedOn: "2026-01-15",
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "asha@example.test" } });
    expect(user.fullName).toBe("Asha P. Patel");
  });

  it("removes the department with null", async () => {
    const res = await api
      .patch(`${staffOf(hospitalA)}/${staffId}`)
      .send({ departmentId: null });

    expect(res.status).toBe(200);
    expect(res.body.department).toBeNull();
  });

  it("rejects an employee code used by someone else with 409", async () => {
    const res = await api
      .patch(`${staffOf(hospitalA)}/${staffId}`)
      .send({ employeeCode: "emp-002" });

    expect(res.status).toBe(409);
  });

  it("rejects unknown fields and an empty body with 422", async () => {
    const unknown = await api.patch(`${staffOf(hospitalA)}/${staffId}`).send({ userId: 5 });
    const empty = await api.patch(`${staffOf(hospitalA)}/${staffId}`).send({});

    expect(unknown.status).toBe(422);
    expect(empty.status).toBe(422);
  });

  it("deactivates and reactivates the login together with the staff record", async () => {
    const off = await api.patch(`${staffOf(hospitalA)}/${staffId}`).send({ active: false });
    expect(off.body).toMatchObject({ active: false, login: { active: false } });

    const on = await api.patch(`${staffOf(hospitalA)}/${staffId}`).send({ active: true });
    expect(on.body).toMatchObject({ active: true, login: { active: true } });
  });
});

describe("PUT /hospitals/:hospitalId/staff/:id/roles", () => {
  let staffId: number;
  let nurseRole: number;
  let adminRole: number;

  beforeEach(async () => {
    nurseRole = await roleId(hospitalA, "nurse");
    adminRole = await roleId(hospitalA, "hospital_admin");
    const res = await createStaff(hospitalA, withLogin(nurse, "asha@example.test", [nurseRole]));
    staffId = res.body.id;
  });

  it("replaces the whole role set", async () => {
    const receptionist = await roleId(hospitalA, "receptionist");
    const res = await api
      .put(`${staffOf(hospitalA)}/${staffId}/roles`)
      .send({ roleIds: [receptionist, adminRole] });

    expect(res.status).toBe(200);
    expect(res.body.roles.map((r: { key: string }) => r.key)).toEqual(["hospital_admin", "receptionist"]);
  });

  it("clears all roles with an empty list", async () => {
    const res = await api.put(`${staffOf(hospitalA)}/${staffId}/roles`).send({ roleIds: [] });

    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([]);
  });

  it("refuses roles for staff without a login with 409", async () => {
    const noLogin = await createStaff(hospitalA, { ...nurse, employeeCode: "EMP-002" });
    const res = await api
      .put(`${staffOf(hospitalA)}/${noLogin.body.id}/roles`)
      .send({ roleIds: [nurseRole] });

    expect(res.status).toBe(409);
  });

  it("returns 404 for a role of another hospital", async () => {
    const res = await api
      .put(`${staffOf(hospitalA)}/${staffId}/roles`)
      .send({ roleIds: [await roleId(hospitalB, "nurse")] });

    expect(res.status).toBe(404);
  });

  it("refuses to remove the last active hospital admin with 409", async () => {
    await api.put(`${staffOf(hospitalA)}/${staffId}/roles`).send({ roleIds: [adminRole] });
    const res = await api
      .put(`${staffOf(hospitalA)}/${staffId}/roles`)
      .send({ roleIds: [nurseRole] });

    expect(res.status).toBe(409);
  });

  it("allows removing an admin when another active admin exists", async () => {
    await api.put(`${staffOf(hospitalA)}/${staffId}/roles`).send({ roleIds: [adminRole] });
    await createStaff(
      hospitalA,
      withLogin({ ...nurse, employeeCode: "EMP-002" }, "ravi@example.test", [adminRole]),
    );

    const res = await api
      .put(`${staffOf(hospitalA)}/${staffId}/roles`)
      .send({ roleIds: [nurseRole] });

    expect(res.status).toBe(200);
  });
});

describe("DELETE /hospitals/:hospitalId/staff/:id", () => {
  it("deactivates instead of deleting", async () => {
    const created = await createStaff(hospitalA, nurse);
    const res = await api.delete(`${staffOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(await prisma.employee.count()).toBe(1);
  });

  it("refuses to deactivate the last active hospital admin with 409", async () => {
    const adminRole = await roleId(hospitalA, "hospital_admin");
    const admin = await createStaff(hospitalA, withLogin(nurse, "asha@example.test", [adminRole]));

    const blocked = await api.delete(`${staffOf(hospitalA)}/${admin.body.id}`);
    expect(blocked.status).toBe(409);

    await createStaff(
      hospitalA,
      withLogin({ ...nurse, employeeCode: "EMP-002" }, "ravi@example.test", [adminRole]),
    );
    const allowed = await api.delete(`${staffOf(hospitalA)}/${admin.body.id}`);
    expect(allowed.status).toBe(200);
  });

  it("returns 404 for another hospital's staff", async () => {
    const created = await createStaff(hospitalB, nurse);
    const res = await api.delete(`${staffOf(hospitalA)}/${created.body.id}`);

    expect(res.status).toBe(404);
  });
});
