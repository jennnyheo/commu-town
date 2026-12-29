import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { lockData } from "./lock";
// .env를 먼저 읽는다.
import "./ports";

/** PostgreSQL 연결. 서버(pg)와 내장 엔진(PGlite)을 같은 방법으로 쓴다. */
export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** 여러 문장을 한 번에 실행한다. */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** 내장 PostgreSQL. dir이 없으면 메모리에만 둔다. */
export async function openEmbedded(dir?: string): Promise<Db> {
  if (dir) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = await PGlite.create(dir);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await db.query<T>(sql, params)).rows,
    exec: async (sql) => void (await db.exec(sql)),
    close: () => db.close(),
  };
}

export function openServer(connectionString: string): Db {
  const pool = new pg.Pool({ connectionString });
  // 쉬고 있던 연결이 끊겨도 서버가 멈추지 않게 한다. 다음 요청 때 새로 연결한다.
  pool.on("error", (error) => console.error("PostgreSQL 연결이 끊겼습니다.", error.message));
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
    exec: async (sql) => void (await pool.query(sql)),
    close: () => pool.end(),
  };
}

/** 공개용은 data, 개발용은 data-dev를 쓴다. 개발하다가 실제 사용자의 데이터를 건드리지 않게 한다. */
export const DATA_DIR =
  process.env.DATA_DIR ??
  join(import.meta.dirname, "..", "..", process.env.NODE_ENV === "production" ? "data" : "data-dev");

/** DATABASE_URL이 있으면 그 서버를, 없으면 DATA_DIR의 내장 PostgreSQL을 쓴다. */
export async function openDb(): Promise<Db> {
  if (process.env.DATABASE_URL) return openServer(process.env.DATABASE_URL);
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  await lockData(join(DATA_DIR, "pg.lock"));
  return openEmbedded(join(DATA_DIR, "pg"));
}
