import { data, Form, Link } from "react-router";
import { z } from "zod";
import { SpotIcon } from "~/components/spot-icon";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { cloudflareContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import type { Route } from "./+types/newsletter-confirm";

const isToken = (value: string | null): value is string => z.uuid().safeParse(value).success;

export function loader({ url }: Route.LoaderArgs) {
  return { valid: isToken(url.searchParams.get("token")) };
}

// Confirming only happens on POST, because mail scanners open every link.
export async function action({ context, url }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  const token = url.searchParams.get("token");
  if (!isToken(token)) return data({ ok: false }, { status: 400 });
  const ok = must(await createServiceClient(env).rpc("confirm_subscription", { p_token: token }));
  if (ok) ctx.waitUntil(flushOutbox(env));
  return data({ ok: Boolean(ok) });
}

export function meta() {
  return [{ title: "Confirm your email | Botanic Bites" }, { name: "robots", content: "noindex" }];
}

export default function NewsletterConfirm({ loaderData, actionData }: Route.ComponentProps) {
  const broken = !loaderData.valid || actionData?.ok === false;
  return (
    <div className="container-page flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      {actionData?.ok ? (
        <div role="status" className="flex flex-col items-center gap-4">
          <SpotIcon name="check" />
          <h1 className="text-3xl font-medium">You're on the list</h1>
          <p className="text-muted-foreground">We will email you about new plants, restocks and care tips.</p>
          <Button asChild size="lg">
            <Link to="/collections/shop-all">Shop all plants</Link>
          </Button>
        </div>
      ) : broken ? (
        <>
          <SpotIcon name="broken-link" />
          <h1 className="text-3xl font-medium">That link doesn't work</h1>
          <p className="text-muted-foreground">
            It may be incomplete or out of date. Sign up again below and we will send a new one.
          </p>
        </>
      ) : (
        <>
          <SpotIcon name="mail" />
          <h1 className="text-3xl font-medium">One more step</h1>
          <p className="text-muted-foreground">Confirm that you want to hear from us.</p>
          <Form method="post">
            <SubmitButton size="lg">Confirm my email address</SubmitButton>
          </Form>
        </>
      )}
    </div>
  );
}
