import "dotenv/config";
import { defineConfig, env } from "prisma/config";

process.env["DIRECT_DATABASE_URL"] ||=
  "postgresql://procureflow_migrator:procureflow_migrator_pass@127.0.0.1:54320/procureflow";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DIRECT_DATABASE_URL"),
  },
});
