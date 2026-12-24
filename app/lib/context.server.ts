import { createContext } from "react-router";
import type { Session } from "./auth.server";

/** Worker bindings and the execution context, set in workers/app.ts. */
export const cloudflareContext = createContext<{ env: Env; ctx: ExecutionContext }>();

/** The signed-in visitor, loaded once per request by the root middleware. */
export const sessionContext = createContext<Session>();
