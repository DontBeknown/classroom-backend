import { Pool } from "@neondatabase/serverless";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/neon-serverless";

config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required to connect to Neon.");

export const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 10000 });
pool.on("error", () => console.error("An idle database connection was lost."));
export const db = drizzle({ client: pool });
