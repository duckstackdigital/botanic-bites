import type { useFetcher } from "react-router";
import { DropdownOption } from "~/components/dropdown";
import { FormField } from "~/components/form-field";
import { Copy, Shuffle, Trash2 } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { pluralise } from "~/lib/format";
import { ConfirmAction } from "./confirm-action";
import { type DiscountDraft, randomCode, summarise } from "./discount-rules";
import { CheckboxField, Section, SelectField, SwitchField } from "./editor-fields";
import { useDraft, useUnsavedGuard } from "./editor-state";
import { PageHeader } from "./page-header";
import { type PickerItem, ProductPicker } from "./product-picker";
import { ErrorSummary, SaveBar } from "./save-bar";

type Props = {
  id: string | null;
  draft: DiscountDraft;
  uses: number;
  collections: PickerItem[];
  products: PickerItem[];
  /** The last save worked. */
  saved: boolean;
  fetcher: ReturnType<typeof useFetcher<{ errors?: Record<string, string> }>>;
};

export function DiscountEditor({ id, draft: initial, uses, collections, products, fetcher, saved }: Props) {
  const { draft, set, dirty } = useDraft(initial);
  const busy = fetcher.state !== "idle";
  const blocker = useUnsavedGuard(dirty, busy);
  const errors = fetcher.data?.errors;
  const save = () => fetcher.submit({ discount: JSON.stringify(draft) }, { method: "post" });

  const titles = (items: PickerItem[], ids: string[]) =>
    items.filter((item) => ids.includes(item.id)).map((item) => item.title);
  const summary = summarise(draft, titles(collections, draft.collectionIds), titles(products, draft.productIds));

  const field = (key: "title" | "value" | "minSubtotal" | "minQuantity" | "usageLimit" | "perCustomerLimit") => ({
    name: key,
    value: draft[key],
    error: errors?.[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(key, event.target.value),
  });
  const date = (key: "startsAt" | "endsAt") => ({
    name: key,
    type: "datetime-local",
    value: draft[key],
    error: errors?.[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(key, event.target.value),
  });

  return (
    <>
      <PageHeader
        title={id ? initial.code || initial.title : "Add discount"}
        description={id ? `Used ${pluralise(uses, "time")}.` : undefined}
        back={{ to: "/admin/discounts", label: "Discounts" }}
      />
      <ErrorSummary errors={errors} />
      {/* Stays in sight while the conditions further down are filled in. */}
      <p className="bg-accent text-accent-foreground sticky top-2 z-10 my-4 rounded-lg p-4 shadow-xs" role="status">
        {summary}
      </p>
      <form
        className="grid grid-cols-1 items-start gap-4 pb-4 lg:grid-cols-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Section title="The discount">
            <SelectField
              label="How shoppers get it"
              value={draft.automatic ? "automatic" : "code"}
              onChange={(value) => set("automatic", value === "automatic")}
            >
              <DropdownOption value="code">They type a code</DropdownOption>
              <DropdownOption value="automatic">It applies by itself</DropdownOption>
            </SelectField>
            {!draft.automatic && (
              <div className="flex items-start gap-2">
                <FormField
                  className="flex-1"
                  label="Code"
                  name="code"
                  required
                  autoCapitalize="characters"
                  autoCorrect="off"
                  maxLength={40}
                  value={draft.code}
                  error={errors?.code}
                  onChange={(event) => set("code", event.target.value.toUpperCase().replace(/\s/g, ""))}
                />
                <Button type="button" variant="outline" className="mt-5" onClick={() => set("code", randomCode())}>
                  <Shuffle aria-hidden />
                  Generate code
                </Button>
              </div>
            )}
            <FormField
              label="Title"
              required
              hint={
                draft.automatic ? "Shown in the cart and on the order." : "For your own list. Shoppers see the code."
              }
              {...field("title")}
            />
            <SelectField
              label="Type"
              value={draft.kind}
              onChange={(v) => {
                set("kind", v as DiscountDraft["kind"]);
                // 10 percent must not quietly become R10.
                set("value", "");
              }}
            >
              <DropdownOption value="percentage">Percentage off</DropdownOption>
              <DropdownOption value="fixed">Amount off</DropdownOption>
              <DropdownOption value="free_shipping">Free delivery</DropdownOption>
            </SelectField>
            {draft.kind !== "free_shipping" && (
              <FormField
                label={draft.kind === "percentage" ? "Percentage" : "Amount (R)"}
                inputMode={draft.kind === "percentage" ? "numeric" : "decimal"}
                required
                {...field("value")}
              />
            )}
            <SwitchField label="Active" checked={draft.isActive} onChange={(v) => set("isActive", v)} />
          </Section>

          <Section title="What it applies to">
            <SelectField
              label="Applies to"
              value={draft.appliesTo}
              onChange={(v) => set("appliesTo", v as DiscountDraft["appliesTo"])}
            >
              <DropdownOption value="all">Everything</DropdownOption>
              <DropdownOption value="collections">Chosen collections</DropdownOption>
              <DropdownOption value="products">Chosen products</DropdownOption>
            </SelectField>
            {draft.appliesTo === "collections" && (
              <ProductPicker
                noun="collection"
                items={collections}
                value={draft.collectionIds}
                onChange={(v) => set("collectionIds", v)}
              />
            )}
            {draft.appliesTo === "products" && (
              <ProductPicker items={products} value={draft.productIds} onChange={(v) => set("productIds", v)} />
            )}
            {errors?.appliesTo && (
              <p role="alert" className="text-destructive text-sm">
                {errors.appliesTo}
              </p>
            )}
            <CheckboxField
              label="Leave out items already on sale"
              checked={draft.excludesSale}
              onChange={(v) => set("excludesSale", v)}
            />
          </Section>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Section title="Conditions">
            <FormField label="Minimum spend (R)" inputMode="decimal" {...field("minSubtotal")} />
            <FormField label="Minimum number of items" inputMode="numeric" {...field("minQuantity")} />
            <FormField label="Total uses allowed" inputMode="numeric" {...field("usageLimit")} />
            <FormField label="Uses per customer" inputMode="numeric" {...field("perCustomerLimit")} />
            <CheckboxField
              label="First order only"
              checked={draft.firstOrderOnly}
              onChange={(v) => set("firstOrderOnly", v)}
            />
          </Section>

          <Section title="Dates">
            <FormField label="Starts" hint="South African time." {...date("startsAt")} />
            <FormField label="Ends" {...date("endsAt")} />
          </Section>

          {id && (
            <Section title="More actions">
              <Button
                type="button"
                variant="outline"
                disabled={busy || dirty}
                onClick={() => fetcher.submit({ intent: "duplicate" }, { method: "post" })}
              >
                <Copy aria-hidden />
                Duplicate discount
              </Button>
              <ConfirmAction
                trigger={
                  <Button type="button" variant="ghost" className="text-destructive" disabled={busy}>
                    <Trash2 aria-hidden />
                    Delete discount
                  </Button>
                }
                title="Delete this discount?"
                description="The code stops working and its usage record is removed. Past orders keep what they paid. To pause it instead, switch off Active."
                action="Delete discount"
                destructive
                onConfirm={() => fetcher.submit({ intent: "delete" }, { method: "post" })}
              />
            </Section>
          )}
        </div>
        <button type="submit" hidden aria-hidden />
      </form>
      <SaveBar dirty={dirty} busy={busy} saved={saved} problems={Object.keys(errors ?? {}).length} blocker={blocker}>
        <Button type="button" disabled={busy || (Boolean(id) && !dirty)} onClick={save}>
          Save discount
        </Button>
      </SaveBar>
    </>
  );
}
