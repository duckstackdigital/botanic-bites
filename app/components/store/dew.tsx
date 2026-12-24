import { cn } from "~/lib/utils";

/** Each tentacle: where it leaves the leaf, and where its drop of dew hangs. */
const TENTACLES = [
  [12, 41, 5, 31],
  [18, 36, 13, 23],
  [25, 31, 23, 17],
  [32, 27, 34, 14],
  [38, 24, 45, 15],
] as const;

/** A sundew leaf whose dew swells drop by drop. For waits that last seconds, where a spinner feels stuck. */
export function Dew({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 48" className={cn("text-brand", className)} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M6 46c8-10 20-19 36-23" strokeWidth="4" />
        {TENTACLES.map(([x1, y1, x2, y2]) => (
          <path key={x1} d={`M${x1} ${y1}L${x2} ${y2}`} strokeWidth="1.5" />
        ))}
      </g>
      {TENTACLES.map(([, , x, y], index) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="4"
          fill="currentColor"
          className="dew-drop"
          style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${index * 180}ms` }}
        />
      ))}
    </svg>
  );
}
