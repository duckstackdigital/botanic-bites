import { imageUrl } from "~/lib/image";

/** Full URL of a stored image, for social cards, structured data and the sitemap. */
export function publicImageUrl(env: Env, path: string | null | undefined): string | null {
  if (!path) return null;
  const url = imageUrl(path, { mediaUrl: `${env.SUPABASE_URL}/storage/v1/object/public/media`, transforms: false });
  return url.startsWith("/") ? `${env.SITE_URL.replace(/\/$/, "")}${url}` : url;
}
