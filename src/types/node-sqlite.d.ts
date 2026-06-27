declare module "node:sqlite" {
  export class StatementSync {
    all(...params: unknown[]): Array<Record<string, unknown> | unknown[]>;
    get(...params: unknown[]): Record<string, unknown> | unknown[] | undefined;
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    columns(): Array<{ name: string; type: string | null }>;
    setReadBigInts(enabled: boolean): void;
    setReturnArrays?(enabled: boolean): void;
  }
  export class DatabaseSync {
    constructor(path: string);
    prepare(sql: string): StatementSync;
    exec(sql: string): void;
    close(): void;
  }
}
