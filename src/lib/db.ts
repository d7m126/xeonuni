import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Kept on globalThis so that reloading in development does not open a new pool each time.
const globalForDb = globalThis as unknown as { db?: PrismaClient };

/**
 * The database client. It is made on first use, so building the app needs no database.
 * Server only: a browser bundle that imports this fails to build, on pg's Node modules.
 */
export function getDb(): PrismaClient {
  if (!globalForDb.db) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env (see README.md).");
    }
    // Without a timeout, pg waits forever for a database that does not answer.
    const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 });
    globalForDb.db = new PrismaClient({ adapter });
  }
  return globalForDb.db;
}
