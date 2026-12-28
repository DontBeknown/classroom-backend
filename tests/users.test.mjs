import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";

test("GET /api/users applies the same filters to the count and page", async t => {
    process.env.DATABASE_URL = "postgresql://test:test@example.invalid/test";
    const { db } = await import("../src/db/index.ts");
    const { default: usersRouter } = await import("../src/routes/users.ts");
    const queries = [];
    t.mock.method(db.$client, "query", async (sql, params) => {
        queries.push({ sql, params });
        return { rows: sql.includes("count(*)") ? [["11"]] : [
            ["1", "Ali", "ali@example.com", true, null, "teacher", null, "2026-01-01", "2026-01-01"]
        ] };
    });

    const server = express().use("/api/users", usersRouter).listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/users";
    const response = await fetch(url + "?search=Ali&role=teacher&page=3&limit=5");

    assert.equal(response.status, 200);
    const { data, pagination } = await response.json();
    assert.equal(data[0].email, "ali@example.com");
    assert.deepEqual(pagination, { page: 3, limit: 5, total: 11, totalPages: 3 });
    const [count, page] = queries;
    assert.match(count.sql, /"name" ilike \$1 or .*"email" ilike \$2\) and .*"role" = \$3/);
    assert.ok(page.sql.includes(count.sql.slice(count.sql.indexOf(" where "))));
    assert.match(page.sql, /order by .*"created_at" desc limit \$4 offset \$5/);
    assert.deepEqual(count.params, ["%Ali%", "%Ali%", "teacher"]);
    assert.deepEqual(page.params, [...count.params, 5, 10]);
});
