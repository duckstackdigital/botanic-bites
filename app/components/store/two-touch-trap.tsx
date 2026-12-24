import { useEffect, useState } from "react";
import { Trap } from "./trap";

const MEMORY_MS = 20_000;

/** Works like the real plant: one touch does nothing, a second within 20 seconds shuts it. */
export function TwoTouchTrap() {
  const [touches, setTouches] = useState(0);
  const shut = touches === 2;

  useEffect(() => {
    if (touches !== 1) return;
    const forget = setTimeout(() => setTouches(0), MEMORY_MS);
    return () => clearTimeout(forget);
  }, [touches]);

  return (
    <div className="grid justify-items-center">
      <button
        type="button"
        onClick={() => setTouches((count) => (count + 1) % 3)}
        aria-label={shut ? "Open the trap" : "Touch the trap"}
        className="focus-visible:ring-ring/50 rounded-full p-2 outline-none focus-visible:ring-[3px]"
      >
        <span key={touches} className={touches === 1 ? "trap-twitch block" : "block"}>
          <Trap state={shut ? "snap" : "open"} className="size-28" />
        </span>
      </button>
      <p role="status" className="text-muted-foreground max-w-72 text-sm text-balance empty:hidden">
        {shut && "Two touches and it shuts. That is how a flytrap tells a fly from a raindrop."}
      </p>
    </div>
  );
}
