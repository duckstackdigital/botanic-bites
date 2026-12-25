import { Minus, Plus } from "~/components/icons";
import { Button } from "~/components/ui/button";

type Props = {
  value: number;
  max: number;
  min?: number;
  onChange: (value: number) => void;
  /** What is being counted, for screen readers. */
  label: string;
};

export function QuantityStepper({ value, max, min = 1, onChange, label }: Props) {
  return (
    <div>
      <fieldset className="border-input bg-card inline-flex items-center rounded-md border">
        <legend className="sr-only">Quantity of {label}</legend>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-r-none"
          aria-label="One less"
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </Button>
        <output className="min-w-8 text-center tabular-nums" aria-live="polite">
          {value}
        </output>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-l-none"
          aria-label="One more"
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </Button>
      </fieldset>
      {value >= max && <p className="text-muted-foreground mt-1 text-sm">That's all we have</p>}
    </div>
  );
}
