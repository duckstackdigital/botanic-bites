import { lazy, Suspense, useEffect, useState } from "react";
import { Skeleton } from "~/components/ui/skeleton";

// TipTap is large and needs a DOM, so it loads in the browser only, on pages that edit text.
const Editor = lazy(() => import("./product-rich-text-content"));

type Props = {
  name: string;
  defaultValue?: string;
  label: string;
  onChange?: (html: string) => void;
};

export function RichTextEditor({ name, defaultValue = "", label, onChange }: Props) {
  const [html, setHtml] = useState(defaultValue);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const fallback = <Skeleton className="h-64 w-full rounded-md" />;
  const losesContent = /<(img|table)[\s>]/i.test(defaultValue);

  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={html} />
      {losesContent && (
        <p className="text-warning text-sm">
          This text has pictures or tables that the editor can't show. Changing the text removes them.
        </p>
      )}
      {mounted ? (
        <Suspense fallback={fallback}>
          <Editor
            label={label}
            content={defaultValue}
            onChange={(next: string) => {
              setHtml(next);
              onChange?.(next);
            }}
          />
        </Suspense>
      ) : (
        fallback
      )}
    </div>
  );
}
