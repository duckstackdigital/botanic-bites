import { FormField } from "~/components/form-field";
import { useRootData } from "~/hooks/use-root-data";
import { MAX_SEO_DESCRIPTION } from "~/lib/constants";
import { decodeEntities } from "~/lib/entities";
import { slugify } from "~/lib/format";
import { Section } from "./editor-fields";

type Props = {
  /** URL path in front of the handle, e.g. "/products/". */
  prefix: string;
  title: string;
  handle: string;
  seoTitle: string;
  seoDescription: string;
  /** Used in the preview while the SEO description is empty. */
  fallbackDescription?: string;
  errors?: Record<string, string>;
  onHandle: (value: string) => void;
  onSeoTitle: (value: string) => void;
  onSeoDescription: (value: string) => void;
};

const plain = (html: string) =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

export function SeoFields(props: Props) {
  const { siteUrl } = useRootData();
  const description = props.seoDescription || plain(props.fallbackDescription ?? "");
  return (
    <Section title="Search engines and link">
      <div className="rounded-lg border p-3">
        <p className="sr-only">How this looks in search results</p>
        <p className="text-muted-foreground truncate text-sm">
          {siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          {props.prefix}
          {props.handle || "…"}
        </p>
        <p className="text-brand truncate text-lg">{props.seoTitle || props.title || "Page title"}</p>
        {description && <p className="text-muted-foreground line-clamp-2 text-sm">{description}</p>}
      </div>
      <FormField
        label="Web address"
        name="handle"
        value={props.handle}
        required
        autoCapitalize="none"
        autoCorrect="off"
        error={props.errors?.handle}
        hint="The last part of the web address. Changing it breaks links to the old one."
        onChange={(event) => props.onHandle(event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
        onBlur={(event) => props.onHandle(slugify(event.target.value))}
      />
      <FormField
        label="Search title"
        name="seoTitle"
        value={props.seoTitle}
        placeholder={props.title}
        maxLength={200}
        error={props.errors?.seoTitle}
        onChange={(event) => props.onSeoTitle(event.target.value)}
      />
      <FormField
        label="Search description"
        name="seoDescription"
        multiline
        rows={3}
        maxLength={MAX_SEO_DESCRIPTION}
        error={props.errors?.seoDescription}
        hint="Search engines show about the first 160 characters."
        value={props.seoDescription}
        onChange={(event) => props.onSeoDescription(event.target.value)}
      />
    </Section>
  );
}
