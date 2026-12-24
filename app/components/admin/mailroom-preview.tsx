import { useState } from "react";
import { Spinner } from "~/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { cn } from "~/lib/utils";

type Props = { subject: string; html: string; busy?: boolean };

/** The rendered email in a sandboxed frame, at phone or computer width. */
export function EmailPreview({ subject, html, busy }: Props) {
  const [width, setWidth] = useState("phone");
  return (
    <section aria-label="Email preview" className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          value={width}
          onValueChange={(value) => value && setWidth(value)}
          aria-label="Preview width"
          className="hidden lg:flex"
        >
          <ToggleGroupItem value="phone" className="px-4">
            Phone
          </ToggleGroupItem>
          <ToggleGroupItem value="desktop" className="px-4">
            Computer
          </ToggleGroupItem>
        </ToggleGroup>
        <span role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
          {busy && (
            <>
              <Spinner />
              Updating
            </>
          )}
        </span>
      </div>
      <p className="text-sm break-words">
        <span className="text-muted-foreground">Subject: </span>
        {subject || "No subject yet"}
      </p>
      <iframe
        title="Email preview"
        // Scripts stay blocked. Same-origin only lets images from a local address load in development.
        sandbox="allow-same-origin"
        srcDoc={html}
        className={cn(
          "bg-card mx-auto h-[70svh] w-full rounded-lg border",
          width === "phone" ? "max-w-[375px]" : "max-w-[680px]",
        )}
      />
    </section>
  );
}
