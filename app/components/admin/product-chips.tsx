import { useId, useState } from "react";
import { Plus, X } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

type Props = {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
};

/** Short values typed one at a time (tags, option values). Enter or a comma adds one. */
export function ChipInput({ label, values, onChange, placeholder }: Props) {
  const id = useId();
  const [text, setText] = useState("");

  const add = () => {
    const next = text
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value && !values.includes(value));
    if (next.length) onChange([...values, ...new Set(next)]);
    setText("");
  };

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {values.map((value) => (
            <li key={value}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onChange(values.filter((v) => v !== value))}
              >
                {value}
                <X aria-hidden />
                <span className="sr-only">Remove</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          placeholder={placeholder}
          enterKeyHint="done"
          onChange={(event) => setText(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== ",") return;
            event.preventDefault();
            add();
          }}
        />
        <Button type="button" variant="outline" size="icon" onClick={add} aria-label={`Add to ${label.toLowerCase()}`}>
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  );
}
