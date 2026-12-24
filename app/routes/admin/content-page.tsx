import { data, redirect, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { useAddedNotice } from "~/components/admin/editor-notices";
import { type PageDraft, PageEditor } from "~/components/admin/product-page-editor";
import { MAX_SEO_DESCRIPTION } from "~/lib/constants";
import { sessionContext } from "~/lib/context.server";
import { slugify } from "~/lib/format";
import { readJson, validationErrors } from "~/lib/products.server";
import { cleanHtml } from "~/lib/sanitize";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/content-page";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.draft.title || "New page"} | Admin` }];
}

const kindSchema = z.enum(["guide", "page", "policy"]);
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const notFound = () => new Response("Page not found", { status: 404 });

export async function loader({ params, url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const blank: PageDraft = {
    title: "",
    handle: "",
    excerpt: "",
    bodyHtml: "",
    imagePath: "",
    isPublished: true,
    seoTitle: "",
    seoDescription: "",
  };
  if (params.id === "new") {
    const kind = kindSchema.catch("guide").parse(url.searchParams.get("kind"));
    return { id: null, version: `new-${kind}`, kind, liveHandle: null, draft: blank };
  }
  if (!z.uuid().safeParse(params.id).success) throw notFound();
  const found = await db.from("pages").select("*").eq("id", params.id).maybeSingle();
  if (found.error) throw new Error(found.error.message);
  const page = found.data;
  if (!page) throw notFound();
  const draft: PageDraft = {
    title: page.title,
    handle: page.handle,
    excerpt: page.excerpt,
    bodyHtml: page.body_html,
    imagePath: page.image_path ?? "",
    isPublished: page.is_published,
    seoTitle: page.seo_title ?? "",
    seoDescription: page.seo_description ?? "",
  };
  return {
    id: page.id,
    version: page.updated_at,
    kind: kindSchema.parse(page.kind),
    liveHandle: page.is_published ? page.handle : null,
    draft,
  };
}

const schema = z.object({
  title: z.string().trim().min(1, "Give the page a title").max(200),
  handle: z.string().trim().max(200),
  excerpt: z.string().trim().max(500),
  bodyHtml: z.string().max(200_000),
  imagePath: z.string(),
  isPublished: z.boolean(),
  seoTitle: z.string().trim().max(200),
  seoDescription: z.string().trim().max(MAX_SEO_DESCRIPTION),
});

type ActionResult = { message?: string; errors?: Record<string, string> };
const reply = (result: ActionResult, status = 200) => data(result, { status });

export async function action({ request, params, url, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const form = await request.formData();
  const id = params.id === "new" ? null : params.id;

  if (form.get("intent") === "delete" && id) {
    const removed = must(await db.from("pages").delete().eq("id", id).select("kind"));
    return redirect(`/admin/content?status=${removed[0]?.kind ?? "guide"}&deleted=1`);
  }

  const parsed = schema.safeParse(readJson(form.get("page")));
  if (!parsed.success) return reply({ errors: validationErrors(parsed.error) }, 400);
  const input = parsed.data;
  const handle = slugify(input.handle || input.title);
  if (!handle) return reply({ errors: { handle: "Use letters or numbers in the web address" } }, 400);

  const row = {
    title: input.title,
    handle,
    excerpt: input.excerpt,
    body_html: cleanHtml(input.bodyHtml),
    image_path: input.imagePath || null,
    is_published: input.isPublished,
    seo_title: input.seoTitle || null,
    seo_description: input.seoDescription || null,
  };
  const written = id
    ? await db.from("pages").update(row).eq("id", id).select("id, kind").single()
    : await db
        .from("pages")
        .insert({ ...row, kind: kindSchema.catch("guide").parse(url.searchParams.get("kind")) })
        .select("id, kind")
        .single();
  if (written.error?.code === "23505") {
    return reply({ errors: { handle: "Another page of this type already uses this web address" } }, 400);
  }
  const { id: pageId, kind: savedKind } = must(written);
  return id ? reply({ message: `${capital(savedKind)} saved` }) : redirect(`/admin/content/${pageId}?added=saved`);
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>({ key: `page-${loaderData.id ?? loaderData.version}` });
  useActionToast(fetcher.data);
  const added = useAddedNotice(loaderData.id, { saved: `${capital(loaderData.kind)} saved` });
  const saved = added || Boolean(fetcher.data?.message);

  return <PageEditor key={`${loaderData.id}:${loaderData.version}`} {...loaderData} saved={saved} fetcher={fetcher} />;
}
