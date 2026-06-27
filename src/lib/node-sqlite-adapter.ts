import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

type ArgType = { scalarType: string; dbType?: string; arity: "scalar" | "list" };
type SqlQuery = { sql: string; args: unknown[]; argTypes: ArgType[] };
type SqlResultSet = { columnNames: string[]; columnTypes: number[]; rows: unknown[][]; lastInsertId?: string };
type IsolationLevel = "READ UNCOMMITTED" | "READ COMMITTED" | "REPEATABLE READ" | "SNAPSHOT" | "SERIALIZABLE";

const ColumnType = { Int32: 0, Int64: 1, Float: 2, Double: 3, Numeric: 4, Boolean: 5, Text: 7, Date: 8, Time: 9, DateTime: 10, Json: 11, Bytes: 13, Uuid: 15, UnknownNumber: 128 } as const;

class Mutex {
  private tail: Promise<void> = Promise.resolve();
  async acquire() {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    return release;
  }
}

function mapDeclaredType(value: string | null) {
  const type = (value ?? "").toUpperCase();
  if (["INT", "INTEGER", "SMALLINT", "TINYINT", "SERIAL"].includes(type)) return ColumnType.Int32;
  if (["BIGINT", "UNSIGNED BIG INT", "INT8"].includes(type)) return ColumnType.Int64;
  if (["FLOAT"].includes(type)) return ColumnType.Float;
  if (["DOUBLE", "DOUBLE PRECISION", "NUMERIC", "REAL"].includes(type)) return ColumnType.Double;
  if (type === "DECIMAL") return ColumnType.Numeric;
  if (["DATETIME", "TIMESTAMP"].includes(type)) return ColumnType.DateTime;
  if (type === "DATE") return ColumnType.Date;
  if (type === "TIME") return ColumnType.Time;
  if (type === "BOOLEAN") return ColumnType.Boolean;
  if (type === "JSONB" || type === "JSON") return ColumnType.Json;
  if (type === "BLOB") return ColumnType.Bytes;
  if (["TEXT", "CLOB", "CHARACTER", "VARCHAR", "NVARCHAR"].includes(type)) return ColumnType.Text;
  return null;
}

function inferType(value: unknown) {
  if (typeof value === "bigint") return ColumnType.Int64;
  if (typeof value === "number") return ColumnType.UnknownNumber;
  if (typeof value === "boolean") return ColumnType.Boolean;
  if (typeof value === "string") return ColumnType.Text;
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return ColumnType.Bytes;
  return ColumnType.Int32;
}

function mapArg(arg: unknown, type: ArgType) {
  if (arg === null || arg === undefined) return null;
  if (typeof arg === "boolean") return arg ? 1 : 0;
  if (typeof arg === "string" && type.scalarType === "int") return Number.parseInt(arg);
  if (typeof arg === "string" && ["float", "decimal"].includes(type.scalarType)) return Number.parseFloat(arg);
  if (typeof arg === "string" && type.scalarType === "bigint") return BigInt(arg);
  if (typeof arg === "string" && type.scalarType === "datetime") return new Date(arg).toISOString().replace("Z", "+00:00");
  if (arg instanceof Date) return arg.toISOString().replace("Z", "+00:00");
  if (typeof arg === "string" && type.scalarType === "bytes") return Buffer.from(arg, "base64");
  return arg;
}

function mapValue(value: unknown, columnType: number) {
  if (typeof value === "bigint") {
    if (columnType === ColumnType.DateTime) return new Date(Number(value)).toISOString();
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : value.toString();
  }
  if (typeof value === "number" && [ColumnType.Int32, ColumnType.Int64].includes(columnType as 0 | 1) && !Number.isInteger(value)) return Math.trunc(value);
  return value;
}

class NodeSqliteQueryable {
  readonly provider = "sqlite";
  readonly adapterName = "anjalis-node-sqlite";
  constructor(protected readonly database: DatabaseSync) {}

  async queryRaw(query: SqlQuery): Promise<SqlResultSet> {
    const statement = this.database.prepare(query.sql);
    statement.setReadBigInts(true);
    statement.setReturnArrays?.(true);
    const args = query.args.map((arg, index) => mapArg(arg, query.argTypes[index]));
    const columns = statement.columns();
    const rawRows = statement.all(...args);
    const rows = rawRows.map((row) => Array.isArray(row) ? row : columns.map((column) => row[column.name]));
    const columnTypes = columns.map((column, index) => {
      const declared = mapDeclaredType(column.type);
      if (declared !== null) return declared;
      const sample = rows.map((row) => row[index]).find((value) => value !== null && value !== undefined);
      return inferType(sample);
    });
    return { columnNames: columns.map((column) => column.name), columnTypes, rows: rows.map((row) => row.map((value, index) => mapValue(value, columnTypes[index]))) };
  }

  async executeRaw(query: SqlQuery) {
    const statement = this.database.prepare(query.sql);
    const args = query.args.map((arg, index) => mapArg(arg, query.argTypes[index]));
    return Number(statement.run(...args).changes);
  }
}

class NodeSqliteTransaction extends NodeSqliteQueryable {
  readonly options = { usePhantomQuery: false };
  constructor(database: DatabaseSync, private readonly release: () => void) { super(database); }
  async commit() { this.release(); }
  async rollback() { this.release(); }
  async createSavepoint(name: string) { this.database.exec(`SAVEPOINT ${name}`); }
  async rollbackToSavepoint(name: string) { this.database.exec(`ROLLBACK TO ${name}`); }
  async releaseSavepoint(name: string) { this.database.exec(`RELEASE SAVEPOINT ${name}`); }
}

class NodeSqliteAdapter extends NodeSqliteQueryable {
  private readonly mutex = new Mutex();
  async executeScript(script: string) { this.database.exec(script); }
  async startTransaction(isolationLevel?: IsolationLevel) {
    if (isolationLevel && isolationLevel !== "SERIALIZABLE") throw new Error(`Unsupported SQLite isolation level: ${isolationLevel}`);
    const release = await this.mutex.acquire();
    try { this.database.exec("BEGIN IMMEDIATE"); return new NodeSqliteTransaction(this.database, release); }
    catch (error) { release(); throw error; }
  }
  getConnectionInfo() { return { supportsRelationJoins: false, maxBindValues: 999 }; }
  async dispose() { this.database.close(); }
}

function databaseFromUrl(url: string) {
  const file = url.replace(/^file:/, "");
  if (file !== ":memory:") mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  return database;
}

export class PrismaNodeSqliteAdapter {
  readonly provider = "sqlite";
  readonly adapterName = "anjalis-node-sqlite";
  constructor(private readonly url: string) {}
  async connect() { return new NodeSqliteAdapter(databaseFromUrl(this.url)); }
  async connectToShadowDb() { return new NodeSqliteAdapter(databaseFromUrl(":memory:")); }
}
