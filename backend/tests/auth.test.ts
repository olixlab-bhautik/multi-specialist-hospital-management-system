import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { ensureDefaultRoles } from "../src/modules/roles/role.service.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();
const AUTH = "/api/v1/auth";
const PASSWORD = "synthetic-pass-1";

let userId: number;
let hospitalId: number;

async function login(email = "asha@example.test", password = PASSWORD) {
  return request(app).post(`${AUTH}/login`).send({ email, password });
}

beforeEach(async () => {
  await resetDatabase();
  const hospital = await prisma.hospital.create({
    data: { name: "City Care Hospital", code: "CCH", timezone: "Asia/Kolkata" },
  });
  hospitalId = hospital.id;
  await ensureDefaultRoles(prisma, hospitalId);
  const nurseRole = await prisma.role.findUniqueOrThrow({
    where: { hospitalId_key: { hospitalId, key: "nurse" } },
  });

  const user = await prisma.user.create({
    data: {
      email: "asha@example.test",
      fullName: "Asha Patel",
      passwordHash: await bcrypt.hash(PASSWORD, 4),
    },
  });
  userId = user.id;
  const membership = await prisma.membership.create({ data: { userId, hospitalId } });
  await prisma.membershipRole.create({
    data: { membershipId: membership.id, roleId: nurseRole.id, hospitalId },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /auth/login", () => {
  it("returns an access token and a refresh token", async () => {
    const res = await login(" ASHA@example.test ");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tokenType: "Bearer", expiresIn: 900 });
    expect(typeof res.body.accessToken).toBe("string");
    expect(typeof res.body.refreshToken).toBe("string");

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.lastLoginAt).not.toBeNull();
  });

  it("stores only a hash of the refresh token", async () => {
    const res = await login();
    const session = await prisma.refreshSession.findFirstOrThrow({ where: { userId } });

    expect(session.tokenHash).not.toBe(res.body.refreshToken);
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the same 401 for a wrong password and an unknown email", async () => {
    const wrongPassword = await login("asha@example.test", "wrong-password");
    const unknownEmail = await login("nobody@example.test");

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it("rejects an inactive user with 401", async () => {
    await prisma.user.update({ where: { id: userId }, data: { active: false } });

    expect((await login()).status).toBe(401);
  });

  it("rejects a user without an active membership with 403", async () => {
    await prisma.membership.updateMany({ where: { userId }, data: { active: false } });

    expect((await login()).status).toBe(403);
  });

  it("rejects invalid input with 422", async () => {
    const res = await request(app).post(`${AUTH}/login`).send({ email: "not-an-email" });

    expect(res.status).toBe(422);
  });
});

describe("POST /auth/refresh", () => {
  it("rotates the refresh token", async () => {
    const first = await login();
    const res = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: first.body.refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.refreshToken).not.toBe(first.body.refreshToken);
    expect(await prisma.refreshSession.count({ where: { userId, revokedAt: null } })).toBe(1);
  });

  it("revokes every session when a used refresh token comes back", async () => {
    const first = await login();
    const second = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: first.body.refreshToken });

    const reuse = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: first.body.refreshToken });
    expect(reuse.status).toBe(401);

    const latest = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: second.body.refreshToken });
    expect(latest.status).toBe(401);
  });

  it("rejects an expired refresh token with 401", async () => {
    const first = await login();
    await prisma.refreshSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: first.body.refreshToken });

    expect(res.status).toBe(401);
  });

  it("rejects an unknown refresh token with 401", async () => {
    const res = await request(app).post(`${AUTH}/refresh`).send({ refreshToken: "made-up" });

    expect(res.status).toBe(401);
  });
});

describe("POST /auth/logout", () => {
  it("revokes the refresh token", async () => {
    const first = await login();
    const res = await request(app)
      .post(`${AUTH}/logout`)
      .send({ refreshToken: first.body.refreshToken });
    expect(res.status).toBe(204);

    const refresh = await request(app)
      .post(`${AUTH}/refresh`)
      .send({ refreshToken: first.body.refreshToken });
    expect(refresh.status).toBe(401);
  });

  it("answers 204 for an unknown token too", async () => {
    const res = await request(app).post(`${AUTH}/logout`).send({ refreshToken: "made-up" });

    expect(res.status).toBe(204);
  });
});

describe("GET /auth/me", () => {
  it("returns the user with roles and permissions per hospital", async () => {
    const { body } = await login();
    const res = await request(app)
      .get(`${AUTH}/me`)
      .set("Authorization", `Bearer ${body.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: userId, email: "asha@example.test", fullName: "Asha Patel" });
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.body.memberships).toEqual([
      {
        hospital: { id: hospitalId, name: "City Care Hospital", code: "CCH" },
        roles: ["nurse"],
        permissions: ["departments:read", "doctors:read"],
      },
    ]);
  });

  it("rejects a missing or malformed Authorization header with 401", async () => {
    const missing = await request(app).get(`${AUTH}/me`);
    const malformed = await request(app).get(`${AUTH}/me`).set("Authorization", "Token abc");

    expect(missing.status).toBe(401);
    expect(malformed.status).toBe(401);
  });

  it("rejects expired, forged and unsigned tokens with 401", async () => {
    const secret = process.env.JWT_SECRET ?? "";
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, secret, {
      subject: String(userId),
      issuer: "hospital-api",
    });
    const forged = jwt.sign({}, "some-other-secret-that-is-long-enough", {
      subject: String(userId),
      issuer: "hospital-api",
    });
    const unsigned = jwt.sign({}, "", { algorithm: "none", subject: String(userId), issuer: "hospital-api" });

    for (const token of [expired, forged, unsigned]) {
      const res = await request(app).get(`${AUTH}/me`).set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });
});

describe("Access session enforcement", () => {
  it("rejects access from a logged-out session while preserving another login", async () => {
    const first = await login();
    const second = await login();
    await request(app).post(`${AUTH}/logout`).send({ refreshToken: first.body.refreshToken }).expect(204);
    await request(app).get("/api/v1/permissions").set("Authorization", `Bearer ${first.body.accessToken}`).expect(401);
    await request(app).get(`${AUTH}/me`).set("Authorization", `Bearer ${second.body.accessToken}`).expect(200);
  });

  it("logs out the rotated session even if the browser sent its previous cookie", async () => {
    const first = await login();
    const rotated = await request(app).post(`${AUTH}/refresh`).send({ refreshToken: first.body.refreshToken }).expect(200);
    await request(app).post(`${AUTH}/logout`).send({ refreshToken: first.body.refreshToken }).expect(204);
    await request(app).get(`${AUTH}/me`).set("Authorization", `Bearer ${rotated.body.accessToken}`).expect(401);
  });

  it("applies account deactivation on global endpoints with no hospital permission middleware", async () => {
    const { body } = await login();
    await prisma.user.update({ where: { id: userId }, data: { active: false } });
    await request(app).get("/api/v1/hospitals").set("Authorization", `Bearer ${body.accessToken}`).expect(401);
  });
});
