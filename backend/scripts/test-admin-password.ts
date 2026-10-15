
import "dotenv/config";
import * as argon2 from "argon2";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { users } from "../src/database/schema";
import { password } from "@inquirer/prompts";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const db = drizzle(pool);
    const email = "church-rey10@gmail.com";

    const [user] = await db
      .select({
        passwordHash: users.passwordHash,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      console.log("Administrator account not found.");
      return;
    }

    if (!user.isActive) {
      console.log("Administrator account is inactive.");
      return;
    }

    const enteredPassword = await password({
      message: "Enter the administrator password to verify",
    });

    const matches = await argon2.verify(
      user.passwordHash,
      enteredPassword,
    );

    console.log(
      matches
        ? "Password verification passed."
        : "Password does not match the stored hash.",
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Password test failed.",
  );
  process.exitCode = 1;
});