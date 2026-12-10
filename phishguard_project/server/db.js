import { DatabaseSync } from "node:sqlite";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

export function openDb(file = "phishguard.db") {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      userName  TEXT NOT NULL UNIQUE,
      userPass  TEXT NOT NULL,          -- scrypt hash (hex), never the plain password
      salt      TEXT NOT NULL,
      scans     INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS stats (
      id           INTEGER PRIMARY KEY CHECK (id = 1),
      totalScanned INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO stats (id, totalScanned) VALUES (1, 0);
  `);
  return db;
}

export function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 64).toString("hex") };
}

export function verifyPassword(password, salt, expectedHex) {
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
