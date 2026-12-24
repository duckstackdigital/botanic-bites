import { cn } from "~/lib/utils";

/** A trumpet pitcher that grows once and lifts its lid. */
export function Pitcher({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 64" className={cn("text-brand", className)} aria-hidden="true">
      <g className="pitcher-tube">
        <path d="M22 63c1-15-3-29-8-41h20c-4 12-7 26-7 41Z" fill="currentColor" />
        <path d="M20 28c3 10 4 19 4 30M28 28c-2 10-2 19-2 30" fill="none" stroke="var(--background)" strokeWidth="1" />
        <ellipse cx="24" cy="22" rx="11" ry="3" fill="var(--background)" stroke="currentColor" strokeWidth="2.4" />
        <path
          className="pitcher-lid"
          d="M14 22C7 15 9 4 19 2c10-1 18 4 21 12-8-5-14-5-18-2-4 2-5 6-8 10Z"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}
