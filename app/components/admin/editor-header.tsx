import { Link } from "react-router";
import { ExternalLink } from "~/components/icons";
import { Button } from "~/components/ui/button";

/** The line under an editor's title: its status and the way to see it in the shop. */
export function HeaderStatus({ to, children }: { to?: string | null; children?: React.ReactNode }) {
  if (!to && !children) return undefined;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {to && (
        <Button asChild variant="outline" size="sm">
          <Link to={to} target="_blank">
            <ExternalLink aria-hidden />
            View in shop
          </Link>
        </Button>
      )}
    </div>
  );
}

/** Shown in the save bar after saving something that shoppers can see. */
export function LiveNotice({ to, unlisted }: { to: string; unlisted?: boolean }) {
  return (
    <span>
      {unlisted ? (
        "Open with the link"
      ) : (
        <>
          Live<span className="max-sm:hidden"> in the shop</span>
        </>
      )}
      <Link to={to} target="_blank" className="text-brand -my-3 ml-2 inline-block py-3 underline">
        View
      </Link>
    </span>
  );
}
