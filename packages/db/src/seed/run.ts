import { resolve } from "node:path";
import { closeDatabaseContext, createDatabaseContext } from "../database";
import { seedDatabase } from "./seed";

const rawUrl = process.env.DATABASE_URL ?? "file:./ready_mix.sqlite";
const databasePath = rawUrl.startsWith("file:") ? resolve(rawUrl.slice("file:".length)) : rawUrl;

const context = createDatabaseContext(databasePath);
try {
  seedDatabase(context);
  console.log(`Seed completed: ${databasePath}`);
} finally {
  closeDatabaseContext(context);
}
