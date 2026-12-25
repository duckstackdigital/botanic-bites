import { redirect } from "react-router";

/** The page number in the address, or 1 when it is missing or makes no sense. */
export function pageNumber(url: URL): number {
  const page = Math.floor(Number(url.searchParams.get("page")));
  return page >= 1 && page <= 1_000_000 ? page : 1;
}

/** Leaves a page past the end, which happens after its last row has moved to another tab or was deleted. */
export function leaveMissingPage(url: URL, error: { code: string } | null): void {
  if (error?.code !== "PGRST103") return;
  const params = new URLSearchParams(url.searchParams);
  params.delete("page");
  throw redirect(`${url.pathname}?${params}`);
}
