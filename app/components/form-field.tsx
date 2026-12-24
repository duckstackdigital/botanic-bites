import { useId } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

type Shared = { label: string; name: string; error?: string; hint?: React.ReactNode; className?: string };
type Props =
  | (Shared & { multiline?: false } & Omit<React.ComponentProps<typeof Input>, keyof Shared>)
  | (Shared & { multiline: true } & Omit<React.ComponentProps<typeof Textarea>, keyof Shared>);

/** Label, control, hint and error, wired together for screen readers. */
export function FormField({ label, name, error, hint, className, ...props }: Props) {
  const id = useId();
  const showHint = Boolean(hint) && !error;
  const describedBy = [showHint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const shared = { id, name, "aria-invalid": Boolean(error), "aria-describedby": describedBy };
  const { multiline, ...rest } = props;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {props.required ? null : <span className="text-muted-foreground font-normal">(optional)</span>}
      </Label>
      {multiline ? (
        <Textarea {...shared} {...(rest as React.ComponentProps<typeof Textarea>)} />
      ) : (
        <Input {...shared} {...(rest as React.ComponentProps<typeof Input>)} />
      )}
      {showHint && (
        <p id={`${id}-hint`} className="text-muted-foreground text-sm">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
