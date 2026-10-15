import "dotenv/config";
import * as argon2 from "argon2";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { users } from "../src/database/schema";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const rl = readline.createInterface({ input, output });
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const fullName = (await rl.question("Admin full name: ")).trim();
    const email = (
      await rl.question("Admin email address: ")
    ).trim().toLowerCase();

    const password = await rl.question(
      "Admin password (input will be visible): ",
    );

    if (!fullName || fullName.length > 150) {
      throw new Error("Name is required and must be at most 150 characters.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      throw new Error("Enter a valid email address.");
    }

    if (password.length < 12 || password.length > 128) {
      throw new Error("Password must be 12–128 characters long.");
    }

    const db = drizzle(pool);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new Error("An account with that email already exists.");
    }

    const passwordHash = await argon2.hash(password);

    await db.insert(users).values({
      fullName,
      email,
      passwordHash,
      role: "admin",
      isActive: true,
    });

    console.log(`Administrator account created for ${email}.`);
  } finally {
    rl.close();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Admin setup failed.",
  );
  process.exitCode = 1;
});