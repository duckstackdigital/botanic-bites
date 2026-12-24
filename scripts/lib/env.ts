import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "~/lib/database.types";

export type ScriptDb = SupabaseClient<Database>;
export type Target = { db: ScriptDb; url: string; host: string };

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Reads the Supabase keys from an env file and returns a client that bypasses
 * row level security. Writing anywhere but this computer needs `--yes`.
 */
export function connect(envFile = ".dev.vars", yes = false): Target {
  let text: string;
  try {
    text = readFileSync(envFile, "utf8");
  } catch {
    throw new Error(`Cannot read ${envFile}. Copy .dev.vars.example and fill it in, or pass --env <file>.`);
  }
  const vars = parseEnv(text);
  const url = vars.SUPABASE_URL;
  const key = vars.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error(`${envFile} needs both SUPABASE_URL and SUPABASE_SECRET_KEY.`);

  const { host, hostname } = new URL(url);
  console.log(`Writing to Supabase at ${host} (from ${envFile})`);
  if (!LOCAL_HOSTS.has(hostname) && !yes) {
    throw new Error(`${host} is not on this computer. Run again with --yes if you mean to change it.`);
  }
  const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return { db, url, host };
}

/** Runs a script's entry point and turns errors into a readable message. */
export function run(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(`\n${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}

/** Unwraps a Supabase result. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}
