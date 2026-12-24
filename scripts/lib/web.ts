/** Downloading from the old shop: politely from its pages, with retries from its image CDN. */
import type { ScriptDb } from "./env";

const USER_AGENT = "botanic-bites-importer";
const PAGE_GAP_MS = 1500;
const MAX_TRIES = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let queue: Promise<unknown> = Promise.resolve();

async function fetchWithBackoff(url: string, accept?: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, ...(accept ? { Accept: accept } : {}) },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= MAX_TRIES) throw new Error(`HTTP ${response.status}`);
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : attempt * 3000);
    } catch (error) {
      const refused = error instanceof Error && error.message.startsWith("HTTP ");
      if (refused || attempt >= MAX_TRIES) throw error;
      await sleep(attempt * 1500);
    }
  }
}

/** One page at a time, 1.5 seconds apart, honouring Retry-After. */
export function politeFetch(url: string): Promise<Response> {
  const result = queue.then(() => fetchWithBackoff(url));
  queue = result.catch(() => {}).then(() => sleep(PAGE_GAP_MS));
  return result;
}

const IMAGE_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
};

/** Asks the CDN for a web-sized copy; Accept makes Shopify convert .heic originals. */
export function sizedImageUrl(src: string): string {
  const url = new URL(src.startsWith("//") ? `https:${src}` : src);
  url.searchParams.set("width", "1800");
  return url.href;
}

/** Copies an image into the media bucket at `<pathWithoutExt>.<ext>` and returns the path. */
export async function copyImage(db: ScriptDb, src: string, pathWithoutExt: string): Promise<string> {
  const response = await fetchWithBackoff(sizedImageUrl(src), "image/webp");
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
  const extension = IMAGE_TYPES[contentType];
  if (!extension) throw new Error(`not a supported image (${contentType || "no content type"})`);

  const path = `${pathWithoutExt}.${extension}`;
  const body = await response.arrayBuffer();
  for (let attempt = 1; ; attempt++) {
    const { error } = await db.storage
      .from("media")
      .upload(path, body, { contentType, upsert: true, cacheControl: "31536000" });
    if (!error) return path;
    if (attempt >= MAX_TRIES) throw new Error(`upload failed: ${error.message}`);
    await sleep(attempt * 1500);
  }
}

/** Runs `task` over `items`, a few at a time. */
export async function pool<T>(items: T[], size: number, task: (item: T) => Promise<void>): Promise<void> {
  const remaining = items.values();
  const worker = async () => {
    for (const item of remaining) await task(item);
  };
  await Promise.all(Array.from({ length: size }, worker));
}
