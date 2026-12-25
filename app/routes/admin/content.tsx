import { FileText, Plus } from "lucide-react";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { PageHeader } from "~/components/admin/page-header";
import { StatusBadge } from "~/components/admin/status-badge";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/content";

const KINDS = {
  guide: { tab: "Guides", add: "Add guide", empty: "Write a care guide and link it to the plants it covers." },
  page: { tab: "Pages", add: "Add page", empty: "Add pages such as About us." },
  policy: { tab: "Policies", add: "Add policy", empty: "Add your shipping, returns and privacy policies." },
};

export function meta() {
  return [{ title: "Content | Admin" }];
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const requested = url.searchParams.get("status") ?? "guide";
  const kind = (Object.hasOwn(KINDS, requested) ? requested : "guide") as keyof typeof KINDS;
  const query = url.searchParams.get("q")?.trim() ?? "";
  let select = db.from("pages").select("id, title, handle, is_published, updated_at").eq("kind", kind).order("title");
  if (query) select = select.ilike("title", `%${query}%`);
  return { kind, query, pages: must(await select) };
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const { kind, query, pages } = loaderData;
  const [params, setParams] = useSearchParams();
  const deleted = params.has("deleted");
  useEffect(() => {
    if (!deleted) return;
    toast.success("Page deleted", { id: "page-deleted" });
    setParams(
      (current) => {
        current.delete("deleted");
        return current;
      },
      { replace: true },
    );
  }, [deleted, setParams]);

  const addButton = (
    <Button asChild>
      <Link to={`/admin/content/new?kind=${kind}`}>
        <Plus aria-hidden />
        {KINDS[kind].add}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Content" actions={addButton} />
      <ListToolbar
        placeholder="Search by title"
        tabs={Object.entries(KINDS).map(([value, { tab }]) => ({ value, label: tab }))}
      />
      <DataList
        rows={pages}
        rowKey={(row) => row.id}
        href={(row) => `/admin/content/${row.id}`}
        columns={[
          { header: "Title", primary: true, cell: (row) => row.title },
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
          {
            header: "Last changed",
            phone: "meta",
            align: "right",
            cell: (row) => (
              <>
                <span className="md:hidden">Changed </span>
                {formatDate(row.updated_at)}
              </>
            ),
          },
        ]}
        empty={
          <EmptyList
            icon={FileText}
            title={query ? "Nothing matches" : "Nothing here yet"}
            text={query ? "Try another search." : KINDS[kind].empty}
          >
            {!query && addButton}
          </EmptyList>
        }
      />
    </>
  );
}
