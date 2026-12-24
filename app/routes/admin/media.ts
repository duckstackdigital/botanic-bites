import { sessionContext } from "~/lib/context.server";
import type { Route } from "./+types/media";

const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
};
const FOLDERS = ["products", "collections", "pages", "store", "campaigns"];
const MAX_BYTES = 10 * 1024 * 1024;

const fail = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

/** Stores one image in the media bucket and returns its path. Staff only, through the layout and RLS. */
export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "");

  if (!(file instanceof File) || file.size === 0) return fail("Choose a photo to upload.");
  if (!FOLDERS.includes(folder)) return fail("Unknown upload folder.");
  const extension = EXTENSIONS[file.type];
  if (!extension) return fail("Only WebP, JPG, PNG and AVIF images can be uploaded.");
  if (file.size > MAX_BYTES) return fail("That image is over 10 MB. Choose a smaller one.");

  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { db } = context.get(sessionContext);
  const { error } = await db.storage.from("media").upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
  });
  if (error) {
    console.error("Image upload failed", error.message);
    return fail("The photo didn't upload. Please try again.", 500);
  }
  return Response.json({ ok: true, path });
}
