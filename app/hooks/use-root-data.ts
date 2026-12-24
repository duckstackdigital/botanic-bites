import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";

export function useRootData() {
  const data = useRouteLoaderData<typeof loader>("root");
  if (!data) throw new Error("Root data is not available here");
  return data;
}
