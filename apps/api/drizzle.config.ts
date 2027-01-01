import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  out: "drizzle",
  schema: "../../packages/database/schema.ts",
  // Only Drizzle Studio connects to a database. Point LOCAL_DB_URL at the SQLite
  // file that wrangler keeps under .wrangler/state/v3/d1.
  dbCredentials: { url: process.env.LOCAL_DB_URL ?? "" },
});
