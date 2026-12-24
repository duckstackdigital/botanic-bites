export type Variant = {
  id: string;
  title: string;
  option_values: string[];
  sku: string | null;
  price_cents: number;
  compare_at_price_cents: number | null;
  /** 9999 means stock is not limited. */
  available_units: number;
};

/** The variant you get by changing one option, keeping as many of the other choices as possible. */
export function variantFor(variants: Variant[], current: Variant, option: number, value: string): Variant {
  const score = (variant: Variant) =>
    variant.option_values.filter((own, index) => own === current.option_values[index]).length;
  return (
    variants.filter((variant) => variant.option_values[option] === value).sort((a, b) => score(b) - score(a))[0] ??
    current
  );
}

export function pickVariant(variants: Variant[], params: URLSearchParams): Variant {
  const fallback = variants.find((variant) => variant.available_units > 0) ?? variants[0];
  // Without JavaScript the option form submits opt0, opt1... instead of a variant id.
  if (params.has("opt0")) {
    const match = variants.find((variant) =>
      variant.option_values.every((value, index) => params.get(`opt${index}`) === value),
    );
    if (match) return match;
  }
  return variants.find((variant) => variant.id === params.get("variant")) ?? fallback;
}
