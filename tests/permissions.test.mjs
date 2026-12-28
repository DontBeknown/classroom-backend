import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";

process.env.DATABASE_URL = "postgresql://test:test@localhost/test";
process.env.BETTER_AUTH_SECRET = "classroom-test-secret-64-characters-sample-only-not-for-production";
process.env.BETTER_AUTH_URL = "http://localhost:8000";
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";

const { handleApiError, router } = await import("../src/routes/classroom.js");
const { createApp } = await import("../src/app.js");
const { auth } = await import("../src/lib/auth.js");

test("auth and dashboard requests load the session before applying a rate limit", async t => {
    t.mock.method(auth.api, "getSession", async ({ headers }) =>
        headers.get("cookie") === "fixture-session=admin" ? { user: { id: "admin-id", role: "admin" } } : null);
    const app = createApp((req, res) => {
        res.status(429).json({ role: req.user?.role ?? "guest" });
    });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}`;

    for (const [method, path] of [["GET", "/api/auth/get-session"], ["POST", "/api/auth/sign-out"], ["GET", "/api/dashboard"]]) {
        const signedIn = await fetch(base + path, { method, headers: { cookie: "fixture-session=admin" } });
        assert.deepEqual(await signedIn.json(), { role: "admin" });
        const guest = await fetch(base + path, { method });
        assert.deepEqual(await guest.json(), { role: "guest" });
    }
});

test("classroom routes enforce role and origin before accessing records", async t => {
    const app = express();
    app.use(express.json(), (req, _res, next) => {
        const role = req.get("x-test-role");
        if (role) req.user = { id: "current-user", role };
        next();
    }, router);
    app.use(handleApiError);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}`;

    const scenarios = [
        ["GET", "/dashboard", undefined, 401],
        ["GET", "/dashboard", "teacher", 403],
        ["GET", "/users", "student", 403],
        ["POST", "/departments", "teacher", 403],
        ["PUT", "/classes/2", "teacher", 403],
        ["POST", "/classes/join", "admin", 403],
        ["POST", "/classes/join", "student", 400],
        ["DELETE", "/users/current-user", "admin", 409],
        ["POST", "/classes/join", "student", 403, "https://example.com"],
    ];
    for (const [method, path, role, status, origin] of scenarios) {
        const headers = {};
        if (role) headers["x-test-role"] = role;
        if (origin) headers.origin = origin;
        const response = await fetch(base + path, { method, headers });
        assert.equal(response.status, status, `${method} ${path} as ${role ?? "guest"}`);
        assert.equal(typeof (await response.json()).error, "string");
    }
});
