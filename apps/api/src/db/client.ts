import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

let pool: pg.Pool | undefined;
let instance: ReturnType<typeof create> | undefined;

function create() {
  pool = new pg.Pool({ connectionString: env().DATABASE_URL, max: 10 });
  return drizzle(pool, { schema });
}

export function db() {
  instance ??= create();
  return instance;
}

export type Db = ReturnType<typeof db>;

export async function closeDb() {
  await pool?.end();
  pool = undefined;
  instance = undefined;
}
