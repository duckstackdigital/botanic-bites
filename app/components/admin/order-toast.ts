import { useEffect } from "react";
import { toast } from "sonner";

export type ActionResult = { ok?: string; error?: string };

/** Announces what an action did, once per response. */
export function useResultToast(result: ActionResult | undefined | null) {
  useEffect(() => {
    if (result?.error) toast.error(result.error);
    else if (result?.ok) toast.success(result.ok);
  }, [result]);
}
