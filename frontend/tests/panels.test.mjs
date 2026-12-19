import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, apiRequest } from "../src/lib/api.ts";
import { readAuditParams, readListParams } from "../src/lib/list-params.ts";

test("lists default to active records and only forward known search fields", () => {
  const { apiQuery } = readListParams({
    page: "-2",
    search: ["  Heart & Lung  ", "other"],
    hospitalId: "5",
    pageSize: "200",
  });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(apiQuery)), {
    page: "1",
    pageSize: "20",
    search: "Heart & Lung",
    active: "true",
  });
});

test("all stays in pagination links and is omitted from the Express query", () => {
  const { apiQuery, values } = readListParams({ active: "all", page: "2", departmentId: "9" }, [9]);
  assert.equal(values.active, "all");
  assert.equal(values.page, "2");
  assert.equal(values.departmentId, "9");
  assert.equal(new URLSearchParams(apiQuery).has("active"), false);
});

test("a department filter has to belong to the selected hospital", () => {
  const { values } = readListParams({ active: "false", departmentId: "9" }, [1, 2]);
  assert.equal(values.active, "false");
  assert.equal(values.departmentId, undefined);
});

test("audit uses its four exact filters and ignores malformed actor IDs", () => {
  const filters = { action: "role.update", resourceType: "role", resourceId: "7", actorUserId: "4" };
  const { values } = readAuditParams({ ...filters, active: "true", search: "abc" });
  assert.deepEqual(values, { ...filters, page: "1", pageSize: "20" });
  assert.equal(readAuditParams({ actorUserId: "invalid" }).values.actorUserId, undefined);
});

function mockApi(t, handle) {
  const previous = process.env.API_URL;
  process.env.API_URL = "http://api.example.test/";
  t.after(() => {
    if (previous === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous;
  });
  t.mock.method(globalThis, "fetch", handle);
}

test("health is outside the versioned API and has no bearer token", async (t) => {
  mockApi(t, async (url, options) => {
    assert.equal(url, "http://api.example.test/health");
    assert.equal(options.headers.authorization, undefined);
    return Response.json({ status: "ok" });
  });
  assert.equal((await apiRequest("/health")).status, "ok");
});

test("authenticated writes preserve decimal strings and never cache responses", async (t) => {
  mockApi(t, async (url, options) => {
    assert.equal(url, "http://api.example.test/api/v1/hospitals/7/doctors/4");
    assert.equal(options.method, "PATCH");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.authorization, "Bearer synthetic-token");
    assert.equal(JSON.parse(options.body).consultationFee, "500.00");
    return Response.json({ id: 4 });
  });
  assert.deepEqual(
    await apiRequest("/hospitals/7/doctors/4", {
      method: "PATCH",
      accessToken: "synthetic-token",
      body: { consultationFee: "500.00" },
    }),
    { id: 4 },
  );
});

test("nested validation paths survive the server-side API client", async (t) => {
  const details = [{ path: "login.email", message: "Invalid email" }];
  mockApi(t, async () =>
    Response.json(
      {
        error: { code: "VALIDATION_ERROR", message: "Invalid request data", details },
      },
      { status: 422 },
    ),
  );
  await assert.rejects(apiRequest("/hospitals/1/staff", { method: "POST", body: {} }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 422);
    assert.deepEqual(error.details, details);
    return true;
  });
});

test("session redirects preserve local destinations and reject redirects outside the app", async () => {
  const { safeSessionDestination } = await import("../src/lib/session-redirect.ts");
  assert.equal(safeSessionDestination("/hospitals/1/patients?page=2"), "/hospitals/1/patients?page=2");
  assert.equal(safeSessionDestination("https://outside.example"), "/");
  assert.equal(safeSessionDestination("/session/refresh"), "/");
});

test("only interactive same-origin requests can rotate a browser session", async () => {
  const { mayRefreshSession } = await import("../src/lib/session-redirect.ts");
  assert.equal(mayRefreshSession(new Headers({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(mayRefreshSession(new Headers({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(mayRefreshSession(new Headers({ "sec-purpose": "prefetch" })), false);
});
