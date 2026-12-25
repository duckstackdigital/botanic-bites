import { data, Form, Link } from "react-router";
import { z } from "zod";
import { SpotIcon } from "~/components/spot-icon";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { cloudflareContext } from "~/lib/context.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import type { Route } from "./+types/unsubscribe";

const isToken = (value: string | null): value is string => z.uuid().safeParse(value).success;

export function loader({ url }: Route.LoaderArgs) {
  return { valid: isToken(url.searchParams.get("token")) };
}

/**
 * Handles both the button below and the one-click POST that mail apps send
 * (List-Unsubscribe=One-Click). Both carry the token in the query string.
 */
export async function action({ context, url }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const token = url.searchParams.get("token");
  if (!isToken(token)) return data({ ok: false }, { status: 400 });
  const email = must(await createServiceClient(env).rpc("unsubscribe", { p_token: token }).maybeSingle());
  return data({ ok: Boolean(email) });
}

export function meta() {
  return [{ title: "Unsubscribe | Botanic Bites" }, { name: "robots", content: "noindex" }];
}

export default function Unsubscribe({ loaderData, actionData }: Route.ComponentProps) {
  const broken = !loaderData.valid || actionData?.ok === false;
  return (
    <div className="container-page flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      {actionData?.ok ? (
        <div role="status" className="flex flex-col items-center gap-4">
          <SpotIcon name="bell-off" />
          <h1 className="text-3xl font-medium">You're unsubscribed</h1>
          <p className="text-muted-foreground">
            You won't get marketing email from us. Messages about your orders still arrive.
          </p>
          <Button asChild variant="outline">
            <Link to="/">Back to the shop</Link>
          </Button>
        </div>
      ) : broken ? (
        <>
          <SpotIcon name="broken-link" />
          <h1 className="text-3xl font-medium">That link doesn't work</h1>
          <p className="text-muted-foreground">Send us a message and we will take you off the list.</p>
          <Button asChild>
            <Link to="/pages/contact">Contact us</Link>
          </Button>
        </>
      ) : (
        <>
          <SpotIcon name="mail" />
          <h1 className="text-3xl font-medium">Unsubscribe from our emails?</h1>
          <p className="text-muted-foreground">You will stop getting restock news and care tips.</p>
          <Form method="post">
            <SubmitButton size="lg">Unsubscribe</SubmitButton>
          </Form>
        </>
      )}
    </div>
  );
}
