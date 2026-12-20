import { drizzle, PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __atelierDb?: PostgresJsDatabase<typeof schema>;
};

function getDbInstance(): PostgresJsDatabase<typeof schema> {
  if (globalForDb.__atelierDb) return globalForDb.__atelierDb;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing required DATABASE_URL environment variable");
  }
  const isProd = process.env.NODE_ENV === "production";
  const queryClient = postgres(connectionString, {
    max: isProd ? 2 : 10,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: isProd ? "require" : undefined,
  });
  globalForDb.__atelierDb = drizzle(queryClient, { schema });
  return globalForDb.__atelierDb;
}

export const db: PostgresJsDatabase<typeof schema> = new Proxy(
  {} as PostgresJsDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      const instance = getDbInstance();
      const value = Reflect.get(instance, prop, receiver);
      return typeof value === "function" ? value.bind(instance) : value;
    },
  }
);

export type Database = typeof db;
