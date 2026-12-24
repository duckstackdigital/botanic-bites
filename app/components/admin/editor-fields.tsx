import { useId } from "react";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { NativeSelect } from "~/components/ui/native-select";
import { Switch } from "~/components/ui/switch";

/** One titled group of fields in an editor. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="bg-card grid grid-cols-1 content-start gap-4 rounded-lg border p-4 sm:p-5">
      <h2 id={id} className="text-lg font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

type ToggleProps = { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void };

export function SwitchField({ label, hint, checked, onChange }: ToggleProps) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Label htmlFor={id} className="grid gap-0.5">
        {label}
        {hint && <span className="text-muted-foreground text-sm font-normal">{hint}</span>}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function CheckboxField({ label, checked, onChange }: Omit<ToggleProps, "hint">) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <Label htmlFor={id} className="flex-1 py-2 font-normal">
        {label}
      </Label>
    </div>
  );
}

type SelectProps = Omit<React.ComponentProps<typeof NativeSelect>, "onChange"> & {
  label: string;
  onChange: (value: string) => void;
};

export function SelectField({ label, onChange, children, ...props }: SelectProps) {
  const id = useId();
  return (
    <div className="grid content-start gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} {...props} onChange={(event) => onChange(event.target.value)} className="w-full">
        {children}
      </NativeSelect>
    </div>
  );
}
