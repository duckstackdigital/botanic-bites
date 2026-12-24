import { useFetcher } from "react-router";
import { SubmitButton } from "~/components/submit-button";
import { Input } from "~/components/ui/input";

export type NewsletterResult = { ok: boolean; message: string };

export function NewsletterForm() {
  const fetcher = useFetcher<NewsletterResult>();
  if (fetcher.data?.ok) {
    return (
      <p role="status" className="max-w-sm">
        {fetcher.data.message}
      </p>
    );
  }
  return (
    <fetcher.Form method="post" action="/newsletter" className="max-w-sm">
      <div className="flex gap-2">
        <Input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email address"
          className="text-foreground"
        />
        {/* Hidden from people; bots fill it in. */}
        <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <SubmitButton fetcher={fetcher} variant="secondary">
          Sign up
        </SubmitButton>
      </div>
      {fetcher.data && !fetcher.data.ok && (
        <p role="alert" className="mt-2 text-sm">
          {fetcher.data.message}
        </p>
      )}
    </fetcher.Form>
  );
}
