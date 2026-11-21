// Prisma 7 does not load .env automatically.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // The CLI (migrate, studio) uses the DIRECT (non-pooled) Neon connection.
    // The runtime client uses the pooled DATABASE_URL via the pg adapter
    // (see src/lib/prisma.ts). A fallback keeps `prisma generate` working
    // where DIRECT_URL is not set (e.g. CI builds).
    url: process.env.DIRECT_URL ?? "",
  },
});
