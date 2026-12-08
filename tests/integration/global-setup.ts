import { execSync } from "node:child_process";

/** Applies pending migrations to the dedicated test database before integration tests run. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://farm:farm@localhost:5432/farm_erp_test?schema=public";
  process.env.TEST_DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
