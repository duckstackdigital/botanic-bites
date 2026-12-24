import { cn } from "~/lib/utils";

type Props = {
  /** open: waiting for the fly. shut: closed and still. snap: closes on the fly. miss: closes as the fly gets away. */
  state: "open" | "shut" | "snap" | "miss";
  className?: string;
};

const TEETH = [23, 29, 35, 41, 47];

/** The trap and fly from the logo, drawn in the current text colour. The movement lives in app/motion.css. */
export function Trap({ state, className }: Props) {
  return (
    <svg viewBox="0 0 64 64" overflow="visible" data-state={state} className={cn("trap", className)} aria-hidden="true">
      <g transform="rotate(-20 12 44)" fill="currentColor" stroke="currentColor" strokeLinecap="round">
        <path d="M12 44c-5 3-6 9-3 16" fill="none" strokeWidth="4" />
        <g className="trap-lower" strokeWidth="1.8">
          <path d="M12 44c5 14 30 19 43 3-13 2-29 1-43-3Z" stroke="none" />
          {TEETH.map((x) => (
            <path key={x} d={`M${x + 4.3} 47l-1.5-7`} />
          ))}
        </g>
        <g className="trap-upper" strokeWidth="1.8">
          <path d="M12 44c5-16 30-21 43-4-13-1-29 0-43 4Z" stroke="none" />
          {TEETH.map((x) => (
            <path key={x} d={`M${x} 41l1.5 7`} />
          ))}
        </g>
      </g>
      <g className="trap-fly" fill="currentColor">
        <g transform="translate(50 20) rotate(-130)">
          <circle cy="-4.6" r="2" />
          <ellipse rx="2.5" ry="4.2" />
          <ellipse cx="-4.4" cy="2.6" rx="1.9" ry="4.6" transform="rotate(42 -4.4 2.6)" />
          <ellipse cx="4.4" cy="2.6" rx="1.9" ry="4.6" transform="rotate(-42 4.4 2.6)" />
        </g>
      </g>
    </svg>
  );
}
