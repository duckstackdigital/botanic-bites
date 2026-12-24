/** Shrinks a photo in the browser before upload, so a phone can send it quickly. */
export type ResizedImage = { blob: Blob; width: number; height: number };

const LONGEST_SIDE = 1600;
const QUALITY = 0.82;

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

export async function resizeImage(file: File): Promise<ResizedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`Your browser can't read ${file.name}. Choose a JPG or PNG photo instead.`);
  }

  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't resize photos. Try another browser.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let blob = await toBlob(canvas, "image/webp");
  // Browsers without a WebP encoder silently hand back a PNG, which is far larger than a JPEG.
  if (blob?.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg");
  if (!blob) throw new Error("The photo could not be processed. Try a smaller one.");
  return { blob, width, height };
}
