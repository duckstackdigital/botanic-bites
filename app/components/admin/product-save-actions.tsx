import { Button } from "~/components/ui/button";
import type { ProductDraft } from "~/lib/products.server";
import { ConfirmAction } from "./confirm-action";
import { isPublished } from "./product-status";

type Props = {
  isNew: boolean;
  status: ProductDraft["status"];
  wasPublished: boolean;
  hasPhotos: boolean;
  dirty: boolean;
  disabled: boolean;
  onSave: (status: ProductDraft["status"]) => void;
};

/** A button that publishes, asking first when shoppers would see an empty picture. */
function Publishing({
  label,
  hasPhotos,
  disabled,
  onPublish,
}: {
  label: string;
  hasPhotos: boolean;
  disabled: boolean;
  onPublish: () => void;
}) {
  const button = (
    <Button type="button" disabled={disabled} onClick={hasPhotos ? onPublish : undefined}>
      {label}
    </Button>
  );
  if (hasPhotos) return button;
  return (
    <ConfirmAction
      trigger={button}
      title="Publish without a photo?"
      description="Shoppers will see an empty picture."
      action="Publish anyway"
      onConfirm={onPublish}
    />
  );
}

/** The save bar's buttons: drafts are saved or published, everything else is saved. */
export function ProductSaveActions({ isNew, status, wasPublished, hasPhotos, dirty, disabled, onSave }: Props) {
  if (isNew || status === "draft") {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || (!isNew && !dirty)}
          onClick={() => onSave("draft")}
        >
          Save draft
        </Button>
        <Publishing
          label="Publish product"
          hasPhotos={hasPhotos}
          disabled={disabled}
          onPublish={() => onSave(isPublished(status) ? status : "active")}
        />
      </>
    );
  }
  if (isPublished(status) && !wasPublished) {
    return (
      <Publishing label="Publish product" hasPhotos={hasPhotos} disabled={disabled} onPublish={() => onSave(status)} />
    );
  }
  return (
    <Button type="button" disabled={disabled || !dirty} onClick={() => onSave(status)}>
      Save product
    </Button>
  );
}
