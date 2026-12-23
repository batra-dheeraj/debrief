import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDb, db } from "./client.js";

await migrate(db(), { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
console.log("Migrations applied");
await closeDb();
