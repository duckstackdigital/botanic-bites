export type ImageConfig = { mediaUrl: string; transforms: boolean };

/**
 * Turns a stored image path into a URL. Paths are relative to the Supabase
 * "media" bucket; absolute URLs and /public files are passed through.
 */
export function imageUrl(path: string, config: ImageConfig, width?: number): string {
  if (path.startsWith("/")) return path;
  const source = /^https?:\/\//.test(path) ? path : `${config.mediaUrl}/${path}`;
  if (width && config.transforms)
    return `/cdn-cgi/image/width=${width},quality=80,format=auto,fit=scale-down/${source}`;
  if (width && source.includes("cdn.shopify.com")) return `${source}${source.includes("?") ? "&" : "?"}width=${width}`;
  return source;
}

const WIDTHS = [320, 480, 640, 960, 1280, 1600];

export function imageSrcSet(path: string, config: ImageConfig): string | undefined {
  const resizable = !path.startsWith("/") && (config.transforms || path.includes("cdn.shopify.com"));
  return resizable ? WIDTHS.map((width) => `${imageUrl(path, config, width)} ${width}w`).join(", ") : undefined;
}
