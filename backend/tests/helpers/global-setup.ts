import { execSync } from "node:child_process";

// Runs once before all tests: bring the test database schema up to date.
export default function setup(): void {
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: "ignore",
  });
}
