import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const configured = process.env.DATABASE_URL ?? "file:./dev.db";
const filename = configured === "file:./dev.db" ? "./prisma/dev.db" : configured.replace(/^file:/, "");
const absolute = path.resolve(filename);
mkdirSync(path.dirname(absolute), { recursive: true });
const database = new DatabaseSync(absolute);
database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");

const hasSchema = Boolean(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Role'").get());
if (!hasSchema) {
  const migration = path.resolve("prisma/migrations/20260627090000_initial/migration.sql");
  if (!existsSync(migration)) throw new Error("Initial migration is missing.");
  database.exec(readFileSync(migration, "utf8"));
  console.log(`Applied initial schema to ${absolute}`);
} else {
  console.log(`Database schema already exists at ${absolute}`);
}
database.close();
