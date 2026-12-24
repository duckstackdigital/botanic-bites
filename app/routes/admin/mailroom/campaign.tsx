import { Copy } from "lucide-react";
import { useEffect } from "react";
import { data, redirect, type ShouldRevalidateFunctionArgs, useFetcher, useRevalidator } from "react-router";
import { CampaignEditor, type EditorResult } from "~/components/admin/mailroom-campaign-editor";
import { Confirm, MailStatus, useActionToast } from "~/components/admin/mailroom-parts";
import { EmailPreview } from "~/components/admin/mailroom-preview";
import { PageHeader } from "~/components/admin/page-header";
import { Button } from "~/components/ui/button";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import type { Database } from "~/lib/database.types";
import { type CampaignDraft, draftProblems, draftSchema } from "~/lib/email/blocks";
import { renderCampaign, sendCampaignBatches, sendCampaignTest, toDraft } from "~/lib/email/campaigns.server";
import { emailImageUrl } from "~/lib/email/data.server";
import { formatDateTime, formatMoney, fromLocalInput, pluralise } from "~/lib/format";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/campaign";

const LIST = "/admin/mailroom/campaigns";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.title ?? "Campaign"} | Admin` }];
}

async function findCampaign(db: Db, id: string) {
  const row = UUID.test(id) ? must(await db.from("campaigns").select("*").eq("id", id).limit(1))[0] : undefined;
  if (!row) throw new Response("Not found", { status: 404 });
  return row;
}

async function insertCampaign(db: Db, values: CampaignDraft, userId: string | undefined) {
  return must(
    await db
      .from("campaigns")
      .insert({ ...values, created_by: userId })
      .select("id")
      .single(),
  ).id;
}

async function countAudience(db: Db, draft: CampaignDraft) {
  return must(await db.rpc("audience_count", { p_audience: draft.audience }));
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const { db, user } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  if (params.id === "new") {
    const blank: CampaignDraft = { name: "", subject: "", preheader: "", audience: { type: "all" }, blocks: [] };
    throw redirect(`${LIST}/${await insertCampaign(db, blank, user?.id)}`);
  }

  const row = await findCampaign(db, params.id);
  const draft = toDraft(row);
  const isDraft = row.status === "draft";
  const [rendered, count, stats, products, discounts, tagged, taggedCustomers] = await Promise.all([
    renderCampaign(env, db, draft),
    isDraft || row.status === "scheduled" ? countAudience(db, draft) : 0,
    db.from("campaign_stats").select("*").eq("campaign_id", row.id).maybeSingle(),
    isDraft
      ? db
          .from("products")
          .select("id, title, product_variants(price_cents), product_images(path, position)")
          .eq("status", "active")
          .order("title")
      : null,
    isDraft ? db.from("discounts").select("code").eq("is_active", true).not("code", "is", null) : null,
    isDraft ? db.from("subscribers").select("tags").not("tags", "eq", "{}").limit(1000) : null,
    isDraft ? db.from("customers").select("tags").not("tags", "eq", "{}").limit(1000) : null,
  ]);

  return {
    id: row.id,
    title: row.name || row.subject || "New campaign",
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    draft,
    preview: { subject: rendered.subject, html: rendered.html, count },
    stats: stats.data,
    products: (products ? must(products) : []).map((product) => {
      const photo = [...product.product_images].sort((a, b) => a.position - b.position)[0];
      const prices = product.product_variants.map((v) => v.price_cents);
      return {
        id: product.id,
        title: product.title,
        image: photo ? emailImageUrl(env, photo.path, 96) : null,
        note: prices.length ? formatMoney(Math.min(...prices)) : "",
      };
    }),
    codes: (discounts ? must(discounts) : []).flatMap((d) => (d.code ? [String(d.code)] : [])),
    tags: [
      ...new Set([tagged, taggedCustomers].flatMap((rows) => (rows ? must(rows) : [])).flatMap((row) => row.tags)),
    ].sort(),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { db, user } = context.get(sessionContext);
  const { env, ctx } = context.get(cloudflareContext);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const row = await findCampaign(db, params.id);
  const fail = (error: string) => data({ error } satisfies EditorResult, { status: 400 });
  const done = (message: string, saved = false) => ({ message, saved }) satisfies EditorResult;

  /** Moves the campaign on only if nobody else has changed its state meanwhile. */
  const transition = async (
    from: string[],
    values: Database["public"]["Tables"]["campaigns"]["Update"],
    message: string,
  ) => {
    const changed = must(await db.from("campaigns").update(values).eq("id", row.id).in("status", from).select("id"));
    return changed.length ? done(message) : fail("The campaign has changed since you opened it. Reload the page.");
  };

  if (intent === "pause") return transition(["sending"], { status: "paused" }, "Campaign paused");
  if (intent === "resume") {
    const result = await transition(["paused"], { status: "sending" }, "Sending resumed");
    ctx.waitUntil(sendCampaignBatches(env));
    return result;
  }
  if (intent === "cancel") {
    const finished_at = new Date().toISOString();
    return transition(["sending", "paused"], { status: "cancelled", finished_at }, "Campaign cancelled");
  }
  if (intent === "unschedule") {
    return transition(["scheduled"], { status: "draft", scheduled_at: null }, "Campaign moved back to drafts");
  }

  let draft = toDraft(row);
  const submitted = form.get("draft");
  if (row.status === "draft" && typeof submitted === "string") {
    let json: unknown = null;
    try {
      json = JSON.parse(submitted);
    } catch {}
    const parsed = draftSchema.safeParse(json);
    if (!parsed.success) return fail("Something in this email is too long or incomplete. Check the last change.");
    draft = parsed.data;
  }

  if (intent === "preview") {
    const [{ subject, html }, count] = await Promise.all([renderCampaign(env, db, draft), countAudience(db, draft)]);
    return { subject, html, count };
  }
  if (intent === "test") {
    if (!user?.email) return fail("Your login has no email address to send to.");
    try {
      await sendCampaignTest(env, db, draft, user.email);
    } catch (error) {
      console.error(error);
      return fail("The test didn't send. Try again in a minute.");
    }
    return done(`Test sent to ${user.email}`);
  }
  if (intent === "duplicate") {
    if (row.status === "draft") await db.from("campaigns").update(draft).eq("id", row.id).eq("status", "draft");
    const name = `Copy of ${draft.name || draft.subject || "campaign"}`.slice(0, 120);
    return redirect(`${LIST}/${await insertCampaign(db, { ...draft, name }, user?.id)}`);
  }

  if (row.status !== "draft") return fail("Only drafts can be changed.");
  if (intent === "delete") {
    must(await db.from("campaigns").delete().eq("id", row.id).eq("status", "draft").select("id"));
    return redirect("/admin/mailroom");
  }

  const saved = must(await db.from("campaigns").update(draft).eq("id", row.id).eq("status", "draft").select("id"));
  if (!saved.length) return fail("The campaign has changed since you opened it. Reload the page.");
  if (intent === "save") return done("Draft saved", true);

  const problems = draftProblems(draft);
  if (problems.length) return fail(problems[0]);

  if (intent === "schedule") {
    const scheduledAt = fromLocalInput(String(form.get("scheduledAt") ?? ""));
    if (!scheduledAt || new Date(scheduledAt) <= new Date()) return fail("Pick a time in the future.");
    return transition(["draft"], { status: "scheduled", scheduled_at: scheduledAt }, "Campaign scheduled");
  }
  if (intent === "send") {
    const count = await countAudience(db, draft);
    if (count === 0) return fail("Nobody is in this audience yet.");
    if (count !== Number(form.get("expected"))) {
      return fail(`The audience is now ${pluralise(count, "person", "people")}. Check it and send again.`);
    }
    const queued = must(await db.rpc("start_campaign", { p_campaign_id: row.id }));
    ctx.waitUntil(sendCampaignBatches(env));
    return done(`Sending to ${pluralise(queued, "person", "people")}`, true);
  }
  return fail("Unknown action.");
}

// Previews and test sends change nothing, so the page need not reload its data.
export function shouldRevalidate({ formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const intent = formData?.get("intent");
  return intent === "preview" || intent === "test" ? false : defaultShouldRevalidate;
}

export default function CampaignPage({ loaderData }: Route.ComponentProps) {
  const { id, title, status, draft, preview, products, codes, tags } = loaderData;
  const fetcherKey = `campaign-${id}`;
  useActionToast(useFetcher<EditorResult>({ key: fetcherKey }).data);
  return (
    <>
      <PageHeader
        title={title}
        back={{ to: "/admin/mailroom", label: "Campaigns" }}
        description={<MailStatus status={status} />}
      />
      {status === "draft" ? (
        <CampaignEditor
          key={id}
          draft={draft}
          preview={preview}
          products={products}
          codes={codes}
          tags={tags}
          fetcherKey={fetcherKey}
        />
      ) : (
        <Overview key={id} {...loaderData} fetcherKey={fetcherKey} />
      )}
    </>
  );
}

/** A campaign that can no longer be edited: what it says, how it did, and what can still be done. */
type OverviewProps = Route.ComponentProps["loaderData"] & { fetcherKey: string };

function Overview({ status, scheduledAt, startedAt, preview, stats, fetcherKey }: OverviewProps) {
  const fetcher = useFetcher<EditorResult>({ key: fetcherKey });
  const { revalidate } = useRevalidator();
  useEffect(() => {
    if (status !== "sending") return;
    const timer = setInterval(() => void revalidate(), 5000);
    return () => clearInterval(timer);
  }, [status, revalidate]);

  const run = (intent: string) => fetcher.submit({ intent }, { method: "post" });
  const busy = fetcher.state !== "idle";
  const sent = stats?.sent ?? 0;
  const share = (value: number | null | undefined) =>
    sent ? `${value ?? 0} (${Math.round(((value ?? 0) / sent) * 100)}%)` : "0";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {status === "scheduled" && (
          <>
            <p className="w-full">Sends {scheduledAt && formatDateTime(scheduledAt)}.</p>
            <Button variant="outline" className="h-11" disabled={busy} onClick={() => run("unschedule")}>
              Unschedule and edit
            </Button>
          </>
        )}
        {status === "sending" && (
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => run("pause")}>
            Pause sending
          </Button>
        )}
        {status === "paused" && (
          <Button className="h-11" disabled={busy} onClick={() => run("resume")}>
            Resume sending
          </Button>
        )}
        {(status === "sending" || status === "paused") && (
          <Confirm
            trigger={
              <Button variant="ghost" className="h-11" disabled={busy}>
                Cancel campaign
              </Button>
            }
            title="Cancel this campaign?"
            description={`${pluralise(stats?.waiting ?? 0, "email")} not yet sent will never go out. This cannot be undone.`}
            action="Cancel campaign"
            destructive
            onConfirm={() => run("cancel")}
          />
        )}
        <Button variant="ghost" className="h-11" disabled={busy} onClick={() => run("duplicate")}>
          <Copy aria-hidden />
          Duplicate
        </Button>
      </div>

      {status !== "scheduled" && (
        <section aria-labelledby="results" className="grid gap-3">
          <h2 id="results" className="text-lg font-medium">
            Results
          </h2>
          {startedAt && <p className="text-muted-foreground text-sm">Started {formatDateTime(startedAt)}</p>}
          <dl className="bg-card grid grid-cols-2 gap-4 rounded-lg border p-4 sm:grid-cols-4">
            {[
              ["Recipients", stats?.recipients ?? 0],
              ["Sent", sent],
              ["Delivered", share(stats?.delivered)],
              ["Opened", share(stats?.opened)],
              ["Clicked", share(stats?.clicked)],
              ["Bounced", stats?.bounced ?? 0],
              ["Marked as spam", stats?.complained ?? 0],
              ["Failed", stats?.failed ?? 0],
              ...(status === "sending" || status === "paused" ? [["Waiting", stats?.waiting ?? 0]] : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground text-sm">{label}</dt>
                <dd className="font-heading text-xl font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground text-sm">
            Opens are approximate: some mail apps hide them and others report them without being read.
          </p>
        </section>
      )}

      <EmailPreview subject={preview.subject} html={preview.html} />
    </div>
  );
}
