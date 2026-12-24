import { FolderOpen, Plus } from "lucide-react";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { PageHeader } from "~/components/admin/page-header";
import { StatusBadge } from "~/components/admin/status-badge";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/collections";

export function meta() {
  return [{ title: "Collections | Admin" }];
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const query = url.searchParams.get("q")?.trim() ?? "";
  let select = db
    .from("collections")
    .select("id, title, image_path, is_published, position, collection_products(count)")
    .order("position")
    .order("title");
  if (query) select = select.ilike("title", `%${query}%`);
  return { collections: must(await select), query };
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const [params, setParams] = useSearchParams();
  const deleted = params.has("deleted");
  useEffect(() => {
    if (!deleted) return;
    toast.success("Collection deleted", { id: "collection-deleted" });
    setParams({}, { replace: true });
  }, [deleted, setParams]);

  const addButton = (
    <Button asChild>
      <Link to="/admin/collections/new">
        <Plus aria-hidden />
        Add collection
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Collections" description="Groups of products shoppers can browse." actions={addButton} />
      <ListToolbar placeholder="Search collections" />
      <DataList
        rows={loaderData.collections}
        rowKey={(row) => row.id}
        href={(row) => `/admin/collections/${row.id}`}
        columns={[
          {
            header: "Collection",
            primary: true,
            cell: (row) => (
              <span className="flex items-center gap-3">
                <StoredImage path={row.image_path} alt="" sizes="3rem" className="size-12 shrink-0 rounded-md" />
                {row.title}
              </span>
            ),
          },
          {
            header: "Products",
            phone: "meta",
            cell: (row) => {
              const count = row.collection_products[0]?.count ?? 0;
              return (
                <>
                  <span className="max-md:hidden">{count}</span>
                  <span className="md:hidden">{pluralise(count, "product")}</span>
                </>
              );
            },
          },
          {
            header: "Visibility",
            phone: "badge",
            cell: (row) => (
              <span className={row.is_published ? "max-md:hidden" : undefined}>
                <StatusBadge tone={row.is_published ? "success" : "neutral"}>
                  {row.is_published ? "Published" : "Hidden"}
                </StatusBadge>
              </span>
            ),
          },
          { header: "Position", cell: (row) => row.position, align: "right" },
        ]}
        empty={
          <EmptyList
            icon={FolderOpen}
            title={loaderData.query ? "No collections match" : "No collections yet"}
            text={loaderData.query ? "Try another search." : "Group plants so shoppers can find them, such as Sundews."}
          >
            {!loaderData.query && addButton}
          </EmptyList>
        }
      />
    </>
  );
}
