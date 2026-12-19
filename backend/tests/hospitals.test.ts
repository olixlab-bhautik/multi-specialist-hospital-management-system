import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { authHeaderFor } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp();
const BASE = "/api/v1/hospitals";

// A logged-in user with no hospitals yet; creating one makes them its admin.
let api: ReturnType<typeof request.agent>;

const validHospital = { name: "City Care Hospital", code: "cch", timezone: "Asia/Kolkata" };

async function createHospital(body: object = validHospital) {
  return api.post(BASE).send(body);
}

beforeEach(async () => {
  await resetDatabase();
  api = request.agent(app).set("Authorization", await authHeaderFor([]));
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /hospitals", () => {
  it("creates a hospital and normalises input", async () => {
    const res = await createHospital({
      ...validHospital,
      name: "  City Care Hospital  ",
      email: " Info@CityCare.example ",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 1,
      name: "City Care Hospital",
      code: "CCH",
      email: "info@citycare.example",
      active: true,
    });
  });

  it("rejects invalid input with 422 and field details", async () => {
    const res = await createHospital({ name: "X", code: "no spaces!", timezone: "Mars/Base" });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["name", "code", "timezone"]));
  });

  it("rejects a duplicate code with 409, case-insensitively", async () => {
    await createHospital();
    const res = await createHospital({ ...validHospital, name: "Other", code: "CCH" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("rejects malformed JSON with 400", async () => {
    const res = await api
      .post(BASE)
      .set("content-type", "application/json")
      .send('{"name":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });
});

describe("GET /hospitals", () => {
  beforeEach(async () => {
    await createHospital();
    await createHospital({ name: "Green Valley Hospital", code: "GVH", timezone: "Asia/Kolkata" });
  });

  it("lists hospitals sorted by name with pagination meta", async () => {
    const res = await api.get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data.map((h: { code: string }) => h.code)).toEqual(["CCH", "GVH"]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
  });

  it("paginates", async () => {
    const res = await api.get(`${BASE}?page=2&pageSize=1`);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].code).toBe("GVH");
    expect(res.body.meta.totalPages).toBe(2);
  });

  it("searches by name or code, case-insensitively", async () => {
    const res = await api.get(`${BASE}?search=GREEN`);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].code).toBe("GVH");
  });

  it("filters by active flag", async () => {
    await api.delete(`${BASE}/2`);
    const res = await api.get(`${BASE}?active=false`);

    expect(res.body.data.map((h: { code: string }) => h.code)).toEqual(["GVH"]);
  });

  it("rejects an invalid query with 422", async () => {
    const res = await api.get(`${BASE}?pageSize=1000`);

    expect(res.status).toBe(422);
  });
});

describe("GET /hospitals/:id", () => {
  it("returns one hospital", async () => {
    await createHospital();
    const res = await api.get(`${BASE}/1`);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("CCH");
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await api.get(`${BASE}/999`);

    expect(res.status).toBe(403);
  });

  it("returns 422 for a non-numeric id", async () => {
    const res = await api.get(`${BASE}/abc`);

    expect(res.status).toBe(422);
  });
});

describe("PATCH /hospitals/:id", () => {
  beforeEach(async () => {
    await createHospital();
  });

  it("updates given fields only", async () => {
    const res = await api.patch(`${BASE}/1`).send({ phone: "+91-20-5550100" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ phone: "+91-20-5550100", name: "City Care Hospital" });
  });

  it("clears an optional field with null", async () => {
    await api.patch(`${BASE}/1`).send({ phone: "+91-20-5550100" });
    const res = await api.patch(`${BASE}/1`).send({ phone: null });

    expect(res.body.phone).toBeNull();
  });

  it("allows keeping its own code", async () => {
    const res = await api.patch(`${BASE}/1`).send({ code: "cch", name: "Renamed" });

    expect(res.status).toBe(200);
  });

  it("rejects a code used by another hospital with 409", async () => {
    await createHospital({ name: "Green Valley Hospital", code: "GVH", timezone: "Asia/Kolkata" });
    const res = await api.patch(`${BASE}/1`).send({ code: "gvh" });

    expect(res.status).toBe(409);
  });

  it("rejects an empty body with 422", async () => {
    const res = await api.patch(`${BASE}/1`).send({});

    expect(res.status).toBe(422);
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await api.patch(`${BASE}/999`).send({ name: "Nope" });

    expect(res.status).toBe(403);
  });
});

describe("DELETE /hospitals/:id", () => {
  it("deactivates instead of deleting, and can be reactivated", async () => {
    await createHospital();

    const deleted = await api.delete(`${BASE}/1`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.active).toBe(false);
    expect(await prisma.hospital.count()).toBe(1);

    const reactivated = await api.patch(`${BASE}/1`).send({ active: true });
    expect(reactivated.body.active).toBe(true);
  });

  it("returns 403 for a hospital the caller does not belong to", async () => {
    const res = await api.delete(`${BASE}/999`);

    expect(res.status).toBe(403);
  });
});

describe("unknown routes", () => {
  it("return JSON 404", async () => {
    const res = await api.get("/api/v1/nope");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
