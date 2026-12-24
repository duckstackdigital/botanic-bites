import { redirect } from "react-router";
import { sessionContext } from "~/lib/context.server";
import type { Route } from "./+types/logout";

export async function action({ context }: Route.ActionArgs) {
  await context.get(sessionContext).db.auth.signOut({ scope: "local" });
  return redirect("/");
}

export function loader() {
  return redirect("/");
}
