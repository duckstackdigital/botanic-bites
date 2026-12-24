/**
 * Gives someone access to /admin.
 *
 * npm run admin:grant -- you@example.com [--role owner|staff] [--env .env.production --yes]
 */
import { parseArgs } from "node:util";
import { connect, must, run, type ScriptDb } from "./lib/env";

async function findUserId(db: ScriptDb, email: string): Promise<string | null> {
  const perPage = 200;
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < perPage) return null;
  }
}

run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { env: { type: "string" }, yes: { type: "boolean", default: false }, role: { type: "string" } },
  });
  const email = positionals[0]?.trim().toLowerCase();
  if (!email?.includes("@")) throw new Error("Usage: npm run admin:grant -- you@example.com [--role owner|staff]");
  if (values.role && values.role !== "owner" && values.role !== "staff") {
    throw new Error("--role must be owner or staff.");
  }

  const { db } = connect(values.env, values.yes);
  let userId = await findUserId(db, email);
  let created = false;
  if (!userId) {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw new Error(error.message);
    userId = data.user.id;
    created = true;
  }

  // Without --role: keep what they have, and make the very first person the owner.
  const staff = must(await db.from("staff").select("user_id, role"));
  const role = values.role ?? staff.find((row) => row.user_id === userId)?.role ?? (staff.length ? "staff" : "owner");
  must(await db.from("staff").upsert({ user_id: userId, role }, { onConflict: "user_id" }).select("user_id"));

  console.log(`${email} now has ${role} access.`);
  if (created) console.log("There was no account for this address, so one was created without a password.");
  console.log("Sign in at /login with an emailed code, then open /admin.");
});
