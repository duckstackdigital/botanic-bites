import { useEffect } from "react";
import { toast } from "sonner";

export type ActionResult = { message?: string; error?: string };

/** Shows what an action sent back, once per response. Errors stay longer, because they need reading. */
export function useActionToast(result: ActionResult | undefined | null) {
  useEffect(() => {
    if (result?.error) toast.error(result.error, { duration: 6000 });
    else if (result?.message) toast.success(result.message);
  }, [result]);
}
