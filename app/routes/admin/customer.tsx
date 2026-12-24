import { Mail, PackageOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { data, Link, useFetcher } from "react-router";
import { z } from "zod";
import { type ActionResult, useActionToast } from "~/components/admin/action-toast";
import { useUnsavedGuard } from "~/components/admin/editor-state";
import { EmptyList } from "~/components/admin/empty-list";
import { customerName, getOrderPrefix } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import { SaveBar } from "~/components/admin/save-bar";
import { OrderBadges } from "~/components/admin/status-badge";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney, pluralise } from "~/lib/format";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/customer";

type Result = ActionResult & { errors?: FieldErrors };

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData ? customerName(loaderData.customer) : "Customer"} | Admin` }];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const notFound = () => new Response("Customer not found", { status: 404 });
  if (!z.uuid().safeParse(params.id).success) throw notFound();
  const found = await db
    .from("customers")
    .select("*, addresses(*), orders(*)")
    .eq("id", params.id)
    .order("created_at", { referencedTable: "orders", ascending: false })
    .maybeSingle();
  if (found.error) throw new Error(found.error.message);
  if (!found.data) throw notFound();
  const [subscriber, prefix] = await Promise.all([
    db.from("subscribers").select("status, consent_at").eq("email", found.data.email).maybeSingle(),
    getOrderPrefix(db),
  ]);
  return { customer: found.data, subscriber: subscriber.error ? null : must(subscriber), prefix };
}

const name = z.string().trim().max(100).default("");
const schema = z.object({
  first_name: name,
  last_name: name,
  phone: z.string().trim().max(30).default(""),
  tags: z
    .string()
    .max(500)
    .default("")
    .transform((value) => [
      ...new Set(
        value
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ]),
});

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return data<Result>({ errors: parsed.errors }, { status: 400 });
  const { error } = await db.from("customers").update(parsed.data).eq("id", params.id);
  if (error) return data<Result>({ error: error.message }, { status: 400 });
  return data<Result>({ message: "Customer saved" });
}

const MARKETING: Record<string, string> = {
  pending: "Asked to subscribe, has not confirmed yet",
  subscribed: "Subscribed to marketing emails",
  unsubscribed: "Unsubscribed",
  bounced: "Emails are bouncing",
  complained: "Marked an email as spam",
};

export default function Customer({ loaderData }: Route.ComponentProps) {
  // A fresh form per customer, so typed values never carry over.
  return <CustomerView key={loaderData.customer.id} {...loaderData} />;
}

function CustomerView({ customer, subscriber, prefix }: Route.ComponentProps["loaderData"]) {
  const fetcher = useFetcher<Result>({ key: `customer-${customer.id}` });
  useActionToast(fetcher.data);
  const [dirty, setDirty] = useState(false);
  const blocker = useUnsavedGuard(dirty);
  useEffect(() => {
    if (fetcher.data?.message) setDirty(false);
  }, [fetcher.data]);
  const errors = fetcher.data?.errors ?? {};
  const paid = customer.orders.filter((order) => order.paid_at);
  const spent = paid.reduce((sum, order) => sum + order.total_cents - order.refunded_cents, 0);

  return (
    <>
      <PageHeader
        title={customerName(customer)}
        back={{ to: "/admin/customers", label: "Customers" }}
        description={
          <>
            <span className="break-all">{customer.email}</span>
            <span className="block">
              {pluralise(paid.length, "paid order")}, {formatMoney(spent)} spent.{" "}
              {subscriber ? MARKETING[subscriber.status] : "Not on the mailing list"}.
            </span>
          </>
        }
        actions={
          <Button asChild variant="outline">
            <a href={`mailto:${customer.email}`}>
              <Mail aria-hidden />
              Email them
            </a>
          </Button>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0">
          <h2 className="mb-2 text-lg font-medium">Orders</h2>
          {customer.orders.length === 0 ? (
            <EmptyList icon={PackageOpen} title="No orders yet" text="Their orders will be listed here." />
          ) : (
            <ul className="bg-card divide-y rounded-lg border">
              {customer.orders.map((order) => (
                <li key={order.id}>
                  <Link to={`/admin/orders/${order.id}`} className="hover:bg-muted/50 block px-4 py-3">
                    <span className="flex justify-between gap-3 font-bold">
                      <span>
                        {prefix}
                        {order.number}
                      </span>
                      <span className="tabular-nums">{formatMoney(order.total_cents)}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-muted-foreground">{formatDate(order.created_at)}</span>
                      <OrderBadges order={order} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid gap-4">
          <section className="bg-card rounded-lg border p-4">
            <h2 className="mb-3 text-lg font-medium">Details</h2>
            <fetcher.Form id="customer" method="post" className="grid gap-3" onChange={() => setDirty(true)}>
              <FormField
                label="First name"
                name="first_name"
                defaultValue={customer.first_name}
                error={errors.first_name}
              />
              <FormField
                label="Last name"
                name="last_name"
                defaultValue={customer.last_name}
                error={errors.last_name}
              />
              <FormField label="Phone" name="phone" type="tel" defaultValue={customer.phone} error={errors.phone} />
              <FormField
                label="Tags"
                name="tags"
                defaultValue={customer.tags.join(", ")}
                hint="Separate with commas. Campaigns can be sent to a tag."
                error={errors.tags}
              />
            </fetcher.Form>
          </section>

          <section className="bg-card rounded-lg border p-4">
            <h2 className="mb-3 text-lg font-medium">Addresses</h2>
            {customer.addresses.length === 0 ? (
              <p className="text-muted-foreground">No saved addresses.</p>
            ) : (
              <ul className="divide-y">
                {customer.addresses.map((address) => (
                  <li key={address.id} className="py-2 first:pt-0 last:pb-0">
                    <address className="not-italic">
                      {[
                        `${address.first_name} ${address.last_name}`.trim(),
                        address.line1,
                        address.line2,
                        address.suburb,
                        `${address.city} ${address.postal_code}`,
                        address.province,
                        address.phone,
                      ]
                        .filter(Boolean)
                        .map((line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ))}
                    </address>
                    {address.is_default && <span className="text-muted-foreground text-sm">Default</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      <SaveBar
        dirty={dirty}
        busy={fetcher.state !== "idle"}
        saved={Boolean(fetcher.data?.message)}
        problems={Object.keys(errors).length}
        blocker={blocker}
      >
        <SubmitButton fetcher={fetcher} form="customer">
          Save customer
        </SubmitButton>
      </SaveBar>
    </>
  );
}
