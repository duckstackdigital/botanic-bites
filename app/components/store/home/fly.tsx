import { cn } from "~/lib/utils";

/** The fly from the logo. It lands once, as the full stop of the headline. */
export function Fly({ className }: { className?: string }) {
  return (
    <span className={cn("fly", className)} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-full rotate-[38deg]" aria-hidden="true">
        <circle cx="12" cy="4.4" r="2.3" />
        <ellipse cx="12" cy="8.8" rx="2.7" ry="2.9" />
        <ellipse cx="12" cy="15.4" rx="2.6" ry="4.6" />
        <g className="fly-wings">
          <path d="M10.6 8.2C5.4 8.4 2 14 1.8 20.4 6 20.6 9.6 15.2 10.6 8.2Z" />
          <path d="M13.4 8.2C18.6 8.4 22 14 22.2 20.4 18 20.6 14.4 15.2 13.4 8.2Z" />
        </g>
        <path
          d="M9.8 7.2 6.4 6.4 4.8 3.8M14.2 7.2 17.6 6.4 19.2 3.8M10.8 2.8 9.6.8M13.2 2.8 14.4.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
