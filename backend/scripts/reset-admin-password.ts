import "dotenv/config";
import * as argon2 from "argon2";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { password } from "@inquirer/prompts";
import { users } from "../src/database/schema";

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
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user || user.role !== "admin") {
      throw new Error("Administrator account not found.");
    }

    const newPassword = await password({
      message: "Enter a NEW administrator password",
    });

    if (newPassword.length < 12 || newPassword.length > 128) {
      throw new Error("Password must be 12–128 characters long.");
    }

    const confirmation = await password({
      message: "Confirm the new administrator password",
    });

    if (newPassword !== confirmation) {
      throw new Error("Passwords do not match. Nothing was changed.");
    }

    const passwordHash = await argon2.hash(newPassword);

    await db
      .update(users)
      .set({
        passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    console.log("Administrator password reset successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Password reset failed.",
  );
  process.exitCode = 1;
});
