import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { openDb } from "./db.js";
import { createApp } from "./server.js";

async function start() {
  const db = openDb(":memory:");
  const server = createServer(createApp(db));
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = "GET", body, token) => {
    const res = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  return { db, server, call };
}

test("register, login, scan counting, password hashing", async () => {
  const { db, server, call } = await start();
  const reg = await call("/register", "POST", { userName: "bethany", password: "correct-horse" });
  assert.equal(reg.status, 201);
  assert.equal((await call("/register", "POST", { userName: "bethany", password: "another-pass" })).status, 409);
  assert.equal((await call("/register", "POST", { userName: "x", password: "short" })).status, 400);
  assert.equal((await call("/login", "POST", { userName: "bethany", password: "wrong-pass!" })).status, 401);
  const login = await call("/login", "POST", { userName: "bethany", password: "correct-horse" });
  assert.equal(login.status, 200);
  assert.equal((await call("/scan", "POST")).status, 401);
  await call("/scan", "POST", undefined, login.body.token);
  await call("/scan", "POST", undefined, login.body.token);
  const stats = await call("/stats", "GET", undefined, login.body.token);
  assert.deepEqual(stats.body, { yourScans: 2, totalScanned: 2 });
  const row = db.prepare("SELECT userPass FROM users").get();
  assert.notEqual(row.userPass, "correct-horse");
  server.close();
});
