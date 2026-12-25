import { Copy, Trash2 } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { ConfirmAction } from "./confirm-action";
import { Section } from "./editor-fields";

type Props = {
  busy: boolean;
  dirty: boolean;
  archived: boolean;
  orderCount: number;
  onRun: (intent: "duplicate" | "archive" | "delete") => void;
};

/** Duplicate, archive and delete for a product that exists. */
export function ProductActions({ busy, dirty, archived, orderCount, onRun }: Props) {
  return (
    <Section title="More actions">
      <Button type="button" variant="outline" disabled={busy || dirty} onClick={() => onRun("duplicate")}>
        <Copy aria-hidden />
        Duplicate product
      </Button>
      {dirty && <p className="text-muted-foreground text-sm">Save your changes before duplicating.</p>}
      {!archived && (
        <ConfirmAction
          trigger={
            <Button type="button" variant="outline" disabled={busy || dirty}>
              Archive product
            </Button>
          }
          title="Archive this product?"
          description="It leaves the shop but keeps its stock and order history. You can make it active again."
          action="Archive product"
          onConfirm={() => onRun("archive")}
        />
      )}
      <ConfirmAction
        trigger={
          <Button type="button" variant="ghost" className="text-destructive" disabled={busy}>
            <Trash2 aria-hidden />
            Delete product
          </Button>
        }
        title="Delete this product for good?"
        description={
          orderCount > 0
            ? "This product appears on past orders. Archiving it is usually better, because deleting removes its stock history and can't be undone."
            : "This removes the product, its stock and its history. It can't be undone."
        }
        action="Delete product"
        destructive
        onConfirm={() => onRun("delete")}
      />
    </Section>
  );
}
