import request from "supertest";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { syncPermissions } from "../src/modules/roles/role.service.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const api = request(createApp());
let hospital: number;
let url: string;
let limited: string;
let admin: string;

beforeEach(async () => {
  await resetDatabase();
  hospital = (
    await prisma.hospital.create({ data: { code: "CCH", name: "City Care", timezone: "UTC" } })
  ).id;
  url = `/api/v1/hospitals/${hospital}`;
  admin = await authHeaderFor([hospital]);
  await syncPermissions(prisma);
  await prisma.role.create({
    data: {
      hospitalId: hospital,
      key: "limited",
      name: "Limited manager",
      permissions: {
        create: [
          { permission: { connect: { key: "roles:write" } } },
          { permission: { connect: { key: "staff:write" } } },
        ],
      },
    },
  });
  limited = await authHeaderFor([hospital], "limited");
});

afterAll(async () => prisma.$disconnect());

it("limits role creation and changes to permissions the caller holds", async () => {
  await api
    .post(`${url}/roles`)
    .set("Authorization", limited)
    .send({ key: "patient_reader", name: "Patient reader", permissions: ["patients:read"] })
    .expect(403);
  const { body } = await api
    .post(`${url}/roles`)
    .set("Authorization", admin)
    .send({ key: "patient_reader", name: "Patient reader", permissions: ["patients:read"] })
    .expect(201);
  await api
    .put(`${url}/roles/${body.id}/permissions`)
    .set("Authorization", limited)
    .send({ permissions: [] })
    .expect(403);
  await api.delete(`${url}/roles/${body.id}`).set("Authorization", limited).expect(403);
  await api
    .post(`${url}/roles`)
    .set("Authorization", limited)
    .send({ key: "staff_manager", name: "Staff manager", permissions: ["staff:write"] })
    .expect(201);
});

it("requires the caller to hold permissions of roles assigned during staff creation or replacement", async () => {
  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { hospitalId_key: { hospitalId: hospital, key: "hospital_admin" } },
  });
  const staff = {
    fullName: "Demo Account",
    employeeCode: "EMP-01",
    designation: "Assistant",
    joinedOn: "2026-01-01",
    login: { email: "staff@example.test", password: "synthetic-pass-1" },
  };
  await api
    .post(`${url}/staff`)
    .set("Authorization", limited)
    .send({ ...staff, roleIds: [adminRole.id] })
    .expect(403);
  const { body } = await api.post(`${url}/staff`).set("Authorization", admin).send(staff).expect(201);
  await api
    .put(`${url}/staff/${body.id}/roles`)
    .set("Authorization", limited)
    .send({ roleIds: [adminRole.id] })
    .expect(403);
});
