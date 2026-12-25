import { Children, isValidElement } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { cn } from "~/lib/utils";

type OptionProps = { value: string; children: React.ReactNode };

/** One choice in a Dropdown, which reads these props. It draws nothing itself. */
export function DropdownOption(_: OptionProps) {
  return null;
}

/** Radix keeps "" for "nothing chosen", so a choice with that value travels under another name. */
const NONE = "__none__";

type Props = Omit<React.ComponentProps<typeof SelectTrigger>, "value" | "defaultValue" | "name" | "children"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Sends the choice with the surrounding form. */
  name?: string;
  required?: boolean;
  autoComplete?: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  children: React.ReactNode;
};

/** The shop's dropdown: shadcn's Select, so the open list matches the rest of the site. */
export function Dropdown({
  value,
  defaultValue,
  onValueChange,
  name,
  required,
  autoComplete,
  disabled,
  placeholder,
  className,
  children,
  ...trigger
}: Props) {
  const options = Children.toArray(children).filter((child) => isValidElement<OptionProps>(child));
  const hasEmpty = options.some((option) => option.props.value === "");
  const inward = (chosen: string | undefined) => (chosen === "" && hasEmpty ? NONE : chosen);

  return (
    <Select
      value={inward(value)}
      defaultValue={inward(defaultValue)}
      onValueChange={(chosen) => onValueChange?.(chosen === NONE ? "" : chosen)}
      name={name}
      required={required}
      autoComplete={autoComplete}
      disabled={disabled}
    >
      <SelectTrigger className={cn("text-foreground", className)} {...trigger}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.props.value} value={inward(option.props.value) as string} className="min-h-10">
            {option.props.children}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
