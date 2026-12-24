import { useState } from "react";
import { cn } from "~/lib/utils";

type Props = React.ComponentProps<"span"> & {
  /** The animation replays whenever this changes. */
  value: string | number;
  /** tw-animate-css classes, for example "zoom-in-50". */
  effect: string;
};

/** Marks a value that just changed. Still on first load, so pages never open with things moving. */
export function OnChange({ value, effect, className, ...props }: Props) {
  const [first] = useState(value);
  return <span key={value} className={cn(className, value !== first && `animate-in ${effect}`)} {...props} />;
}
