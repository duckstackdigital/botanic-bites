import { useState } from "react";
import { FormField } from "~/components/form-field";
import { Plus, Trash2 } from "~/components/icons";
import { Button } from "~/components/ui/button";
import type { VariantDraft } from "~/lib/products.server";
import { CheckboxField } from "./editor-fields";
import { ChipInput } from "./product-chips";

export type OptionDraft = { name: string; values: string[] };

type Props = {
  options: OptionDraft[];
  variants: VariantDraft[];
  /** Variants as loaded, so removing and re-adding a value brings the same record back. */
  saved: VariantDraft[];
  errors?: Record<string, string>;
  onChange: (options: OptionDraft[], variants: VariantDraft[]) => void;
};

export const emptyVariant = (): VariantDraft => ({
  optionValues: [],
  price: "",
  compareAt: "",
  sku: "",
  stock: "",
  initialStock: "",
  weight: "",
  trackInventory: true,
  allowBackorder: false,
});

const same = (a: string[], b: string[]) => a.length === b.length && a.every((value, i) => value === b[i]);
/** True when one list of option values is the other with whole options added or taken away. */
const overlaps = (a: string[], b: string[]) => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length === long.length) return false;
  let found = 0;
  for (const value of long) if (value === short[found]) found++;
  return found === short.length;
};

/**
 * Rebuilds the variant grid from the options. Existing variants are matched by
 * their option values so stock and order history stay with them.
 */
export function buildVariants(options: OptionDraft[], current: VariantDraft[], saved: VariantDraft[]): VariantDraft[] {
  const filled = options.filter((option) => option.values.length);
  const combos = filled.reduce<string[][]>(
    (rows, option) => rows.flatMap((row) => option.values.map((value) => [...row, value])),
    [[]],
  );
  const pool = [...current, ...saved];
  const used = new Set<string>();
  const take = (variant: VariantDraft | undefined) => {
    if (variant?.id) used.add(variant.id);
    return variant;
  };
  const free = (variant: VariantDraft) => !variant.id || !used.has(variant.id);

  const exact = combos.map((combo) => take(pool.find((v) => free(v) && same(v.optionValues, combo))));
  return combos.map((optionValues, i) => {
    const match = exact[i] ?? take(pool.find((v) => free(v) && overlaps(v.optionValues, optionValues)));
    if (match) return { ...match, optionValues };
    // A brand new combination starts with the first variant's price, which is usually right.
    const { price = "", compareAt = "", weight = "" } = current[0] ?? {};
    return { ...emptyVariant(), price, compareAt, weight, optionValues };
  });
}

export function VariantEditor({ options, variants, saved, errors, onChange }: Props) {
  const apply = (next: OptionDraft[]) => onChange(next, buildVariants(next, variants, saved));
  const setOption = (index: number, option: OptionDraft) => options.map((item, i) => (i === index ? option : item));
  const patch = (index: number, change: Partial<VariantDraft>) =>
    onChange(
      options,
      variants.map((variant, i) => (i === index ? { ...variant, ...change } : variant)),
    );
  const hasOptions = options.some((option) => option.values.length);
  const removed = saved.filter((variant) => !variants.some((v) => v.id === variant.id));
  const [showExtras, setShowExtras] = useState(false);
  // A problem in a folded field has to be visible to be fixed.
  const extras = showExtras || Object.keys(errors ?? {}).some((key) => /\.(sku|weight|compareAt)$/.test(key));
  const toggle = (
    <Button type="button" variant="link" className="justify-self-start px-0" onClick={() => setShowExtras(!extras)}>
      {extras ? "Hide SKU, weight and stock settings" : "SKU, weight and stock settings"}
    </Button>
  );

  return (
    <div className="grid gap-4">
      {!hasOptions && variants[0] && (
        <>
          <VariantFields variant={variants[0]} index={0} errors={errors} extras={extras} patch={patch} />
          {toggle}
        </>
      )}

      {options.map((option, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: options have no identity beyond their position
        <div key={index} className="grid gap-3 border-t pt-4">
          <div className="flex items-start gap-2">
            <FormField
              className="flex-1"
              label="Option name"
              name={`option-${index}`}
              required
              placeholder="Size"
              value={option.name}
              error={errors?.[`optionNames.${index}`]}
              onChange={(event) => onChange(setOption(index, { ...option, name: event.target.value }), variants)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="mt-5"
              aria-label={`Remove option ${option.name || index + 1}`}
              onClick={() => apply(options.filter((_, i) => i !== index))}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
          <ChipInput
            label={`${option.name || "Option"} values`}
            placeholder="Type a value, then press enter"
            values={option.values}
            onChange={(values) => apply(setOption(index, { ...option, values }))}
          />
        </div>
      ))}

      {options.length < 3 && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => onChange([...options, { name: options.length ? "" : "Size", values: [] }], variants)}
        >
          <Plus aria-hidden />
          {options.length ? "Add another option" : "Add options such as size"}
        </Button>
      )}

      {errors?.variants && (
        <p role="alert" className="text-destructive text-sm">
          {errors.variants}
        </p>
      )}
      {removed.length > 0 && (
        <p role="status" className="text-warning text-sm">
          Saving removes {removed.map((variant) => variant.optionValues.join(" / ") || "the single variant").join(", ")}
          , including stock and stock history.
        </p>
      )}

      {hasOptions && (
        <ul className="grid gap-3">
          {variants.map((variant, index) => (
            <li key={variant.optionValues.join("\u0000")} className="grid gap-3 rounded-lg border p-3">
              <h3 className="font-medium">{variant.optionValues.join(" / ")}</h3>
              <VariantFields variant={variant} index={index} errors={errors} extras={extras} inList patch={patch} />
            </li>
          ))}
        </ul>
      )}
      {hasOptions && toggle}
    </div>
  );
}

type FieldsProps = {
  variant: VariantDraft;
  index: number;
  errors?: Record<string, string>;
  extras: boolean;
  /** One of several sizes, where an empty "was" price is folded away too. */
  inList?: boolean;
  patch: (index: number, change: Partial<VariantDraft>) => void;
};

function VariantFields({ variant, index, errors, extras, inList, patch }: FieldsProps) {
  // Decided once, so clearing the field does not make it vanish while typing.
  const [hadWasPrice] = useState(variant.compareAt !== "");
  const field = (key: "price" | "compareAt" | "sku" | "stock" | "weight") => ({
    name: `variant-${index}-${key}`,
    value: variant[key],
    error: errors?.[`variants.${index}.${key}`],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => patch(index, { [key]: event.target.value }),
  });
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <FormField label="Price (R)" inputMode="decimal" required {...field("price")} />
      <FormField
        label={variant.trackInventory ? "In stock" : "Stock (not counted)"}
        inputMode="numeric"
        required
        placeholder="0"
        {...field("stock")}
      />
      {(!inList || extras || hadWasPrice) && <FormField label="Was (R)" inputMode="decimal" {...field("compareAt")} />}
      {extras && (
        <>
          <FormField label="SKU" autoCapitalize="characters" {...field("sku")} />
          <FormField label="Weight (g)" inputMode="numeric" {...field("weight")} />
          <div className="col-span-full grid sm:grid-cols-2">
            <CheckboxField
              label="Count stock"
              checked={variant.trackInventory}
              onChange={(trackInventory) => patch(index, { trackInventory })}
            />
            <CheckboxField
              label="Keep selling when sold out"
              checked={variant.allowBackorder}
              onChange={(allowBackorder) => patch(index, { allowBackorder })}
            />
          </div>
        </>
      )}
    </div>
  );
}
