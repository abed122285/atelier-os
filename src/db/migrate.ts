import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db } from "./index";
import fs from "fs";
import path from "path";

async function runMigrations() {
  console.log("[ATELIER OS] Starting PostgreSQL database migrations...");
  try {
    const migrationsFolder = path.resolve(process.cwd(), "drizzle");
    const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
    if (!fs.existsSync(journalPath)) {
      console.error(
        "[ATELIER OS] Missing drizzle/meta/_journal.json. Apply SQL migrations in supabase/migrations/ (via `supabase db push` or Supabase SQL Editor) or run `npm run db:generate` first."
      );
      process.exitCode = 1;
      return;
    }
    await migrate(db, { migrationsFolder });
    console.log("[ATELIER OS] Migrations applied successfully from:", migrationsFolder);
  } catch (error) {
    console.error("[ATELIER OS] Migration failed:", error);
    process.exitCode = 1;
  }
}

runMigrations();
