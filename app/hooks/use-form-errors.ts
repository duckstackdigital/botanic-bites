import { useState } from "react";
import type { FieldErrors } from "~/lib/forms.server";

const NONE: FieldErrors = {};

/** Errors from the last submit, minus the fields edited since. Use as `<Form onChange={onChange}>`. */
export function useFormErrors(errors: FieldErrors = NONE) {
  const [edited, setEdited] = useState({ from: errors, names: [] as string[] });
  const names = edited.from === errors ? edited.names : [];
  const onChange = (event: React.FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    if (name in errors && !names.includes(name)) setEdited({ from: errors, names: [...names, name] });
  };
  const visible: FieldErrors = Object.fromEntries(Object.entries(errors).filter(([name]) => !names.includes(name)));
  return { errors: visible, onChange };
}
