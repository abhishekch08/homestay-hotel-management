import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const configured = process.env.DATABASE_URL ?? "file:./dev.db";
const filename = configured === "file:./dev.db" ? "./prisma/dev.db" : configured.replace(/^file:/, "");
const absolute = path.resolve(filename);
mkdirSync(path.dirname(absolute), { recursive: true });
const database = new DatabaseSync(absolute);
database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");

const migrationsPath = path.resolve("prisma/migrations");
const migrations = readdirSync(migrationsPath, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(path.join(migrationsPath, entry.name, "migration.sql")))
  .map((entry) => entry.name)
  .sort();
if (!migrations.length) throw new Error("No database migrations were found.");

const hasSchema = Boolean(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Role'").get());
database.exec("CREATE TABLE IF NOT EXISTS _AppMigration (name TEXT PRIMARY KEY, appliedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
if (hasSchema && !(database.prepare("SELECT 1 FROM _AppMigration LIMIT 1").get())) {
  database.prepare("INSERT INTO _AppMigration (name) VALUES (?)").run(migrations[0]);
}

for (const name of migrations) {
  if (database.prepare("SELECT 1 FROM _AppMigration WHERE name = ?").get(name)) continue;
  const migrationFile = path.join(migrationsPath, name, "migration.sql");
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(readFileSync(migrationFile, "utf8"));
    database.prepare("INSERT INTO _AppMigration (name) VALUES (?)").run(name);
    database.exec("COMMIT");
    console.log(`Applied migration ${name}`);
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

console.log(`Database schema is current at ${absolute}`);
database.close();
