import { type FetcherWithComponents, useNavigation } from "react-router";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";

type Props = React.ComponentProps<typeof Button> & {
  /** Pass the fetcher when the button sits inside <fetcher.Form>. */
  fetcher?: Pick<FetcherWithComponents<unknown>, "state" | "formData">;
};

/** Submit button that shows progress and blocks double submits. With name and value set, it only reacts to its own submit. */
export function SubmitButton({ fetcher, children, disabled, ...props }: Props) {
  const navigation = useNavigation();
  const { state, formData } = fetcher ?? navigation;
  const isOwnSubmit = !props.name || formData?.get(props.name) === String(props.value ?? "");
  const busy = state !== "idle" && formData != null && isOwnSubmit;
  return (
    <Button type="submit" disabled={disabled || busy} aria-busy={busy} {...props}>
      {busy && <Spinner />}
      {children}
    </Button>
  );
}
