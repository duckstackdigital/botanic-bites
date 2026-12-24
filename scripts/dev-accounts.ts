/**
 * Creates sign-ins for local development:  npm run db:dev-accounts
 * connect() without `yes` refuses any database that is not on this computer.
 */
import { connect, must, run } from "./lib/env";

const PASSWORD = "local-dev-only";
const ACCOUNTS = [
  { email: "owner@botanicbites.test", first_name: "Local", last_name: "Owner", isOwner: true },
  { email: "customer@botanicbites.test", first_name: "Thandi", last_name: "Nkosi", isOwner: false },
];

run(async () => {
  const { db } = connect();
  for (const { email, first_name, last_name, isOwner } of ACCOUNTS) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { first_name, last_name },
    });
    if (error && error.code !== "email_exists") throw error;
    if (isOwner && data.user) must(await db.from("staff").upsert({ user_id: data.user.id, role: "owner" }).select());
    console.log(`${email}  password: ${PASSWORD}${isOwner ? "  (store owner)" : ""}`);
  }
});
