import { defineConfig } from "prisma/config";

// The Prisma CLI does not read .env by itself. A variable that is already set wins.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Not `env("DATABASE_URL")`: that throws when unset, and `prisma generate` needs no database.
  datasource: { url: process.env.DATABASE_URL },
});
