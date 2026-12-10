import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { openDb, hashPassword, verifyPassword } from "./db.js";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function createApp(db) {
  const sessions = new Map(); // token -> { userId, expires }

  const json = (res, code, body) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    res.end(JSON.stringify(body));
  };

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let data = "";
      req.on("data", (c) => { data += c; if (data.length > 10_000) { reject(new Error("Body too large")); req.destroy(); } });
      req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error("Invalid JSON")); } });
    });

  const authUser = (req) => {
    const token = (req.headers.authorization || "").replace(/^Bearer /, "");
    const s = sessions.get(token);
    if (!s || s.expires < Date.now()) { sessions.delete(token); return null; }
    return s.userId;
  };

  const newSession = (userId) => {
    const token = randomBytes(32).toString("hex");
    sessions.set(token, { userId, expires: Date.now() + TOKEN_TTL_MS });
    return token;
  };

  return async (req, res) => {
    if (req.method === "OPTIONS") return json(res, 204, {});
    try {
      const url = new URL(req.url, "http://localhost");

      if (req.method === "POST" && url.pathname === "/register") {
        const { userName, password } = await readBody(req);
        if (!userName || typeof userName !== "string" || userName.length > 40) return json(res, 400, { error: "Enter a username (max 40 characters)." });
        if (typeof password !== "string" || password.length < 8) return json(res, 400, { error: "Password must be at least 8 characters." });
        const { salt, hash } = hashPassword(password);
        try {
          const r = db.prepare("INSERT INTO users (userName, userPass, salt) VALUES (?, ?, ?)").run(userName, hash, salt);
          return json(res, 201, { token: newSession(Number(r.lastInsertRowid)), userName });
        } catch {
          return json(res, 409, { error: "That username is taken." });
        }
      }

      if (req.method === "POST" && url.pathname === "/login") {
        const { userName, password } = await readBody(req);
        const row = db.prepare("SELECT id, userPass, salt FROM users WHERE userName = ?").get(String(userName));
        if (!row || typeof password !== "string" || !verifyPassword(password, row.salt, row.userPass)) {
          return json(res, 401, { error: "Wrong username or password." });
        }
        return json(res, 200, { token: newSession(row.id), userName });
      }

      if (req.method === "POST" && url.pathname === "/scan") {
        const userId = authUser(req);
        if (!userId) return json(res, 401, { error: "Unauthorized" });
        db.prepare("UPDATE users SET scans = scans + 1 WHERE id = ?").run(userId);
        db.prepare("UPDATE stats SET totalScanned = totalScanned + 1 WHERE id = 1").run();
        return json(res, 200, { ok: true });
      }

      if (req.method === "GET" && url.pathname === "/stats") {
        const userId = authUser(req);
        if (!userId) return json(res, 401, { error: "Unauthorized" });
        const mine = db.prepare("SELECT scans FROM users WHERE id = ?").get(userId);
        const total = db.prepare("SELECT totalScanned FROM stats WHERE id = 1").get();
        return json(res, 200, { yourScans: mine.scans, totalScanned: total.totalScanned });
      }

      json(res, 404, { error: "Not found" });
    } catch (e) {
      json(res, 400, { error: e.message });
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  createServer(createApp(openDb())).listen(port, "127.0.0.1", () =>
    console.log(`PhishGuard server listening on http://localhost:${port}`));
}
