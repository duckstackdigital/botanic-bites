import { Form } from "react-router";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { type Variant, variantFor } from "./variants";

type Props = {
  names: string[];
  variants: Variant[];
  selected: Variant;
  onSelect: (variant: Variant) => void;
};

export function VariantPicker({ names, variants, selected, onSelect }: Props) {
  if (!names.length || variants.length < 2) return null;
  return (
    <Form method="get" preventScrollReset className="grid gap-4">
      {names.map((name, option) => {
        const values = [...new Set(variants.map((variant) => variant.option_values[option]).filter(Boolean))];
        return (
          <fieldset key={name}>
            <legend className="mb-2 font-bold">{name}</legend>
            <div className="flex flex-wrap gap-2">
              {values.map((value) => {
                const target = variantFor(variants, selected, option, value);
                const soldOut = target.available_units === 0;
                return (
                  <label key={value} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`opt${option}`}
                      value={value}
                      checked={selected.option_values[option] === value}
                      onChange={() => onSelect(target)}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        "border-input bg-card peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-ring/50 flex min-h-11 min-w-11 items-center justify-center rounded-md border px-4 peer-focus-visible:ring-[3px]",
                        soldOut && "line-through opacity-70",
                      )}
                    >
                      {value}
                      {soldOut && <span className="sr-only">, sold out</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <noscript>
        <Button type="submit" variant="outline">
          Show this option
        </Button>
      </noscript>
    </Form>
  );
}
