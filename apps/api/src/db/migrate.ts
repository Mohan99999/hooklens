import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseEnv } from "@hooklens/shared";
import { createDb } from "./client.js";

const env = parseEnv(process.env);
const { db, pool } = createDb(env.DATABASE_URL);
await migrate(db, { migrationsFolder: new URL("./migrations", import.meta.url).pathname });
await pool.end();
console.log("migrations applied");
