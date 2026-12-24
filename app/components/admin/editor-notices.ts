import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

/**
 * Creating a record redirects to its page with `?added=…`. This shows what happened once and
 * returns true while that record is still open, so its save bar can say it is saved.
 */
export function useAddedNotice(id: string | null, notices: Record<string, string>) {
  const [params, setParams] = useSearchParams();
  const added = params.get("added");
  const notice = added === null ? null : (notices[added] ?? Object.values(notices)[0]);
  const [fresh, setFresh] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    toast.success(notice, { id: `added-${id}` });
    setFresh(id);
    setParams({}, { replace: true, preventScrollReset: true });
  }, [notice, id, setParams]);

  return id !== null && fresh === id;
}
