import { EyeOff } from "~/components/icons";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";

export function DraftBanner() {
  return (
    <Alert className="mb-4">
      <EyeOff aria-hidden />
      <AlertTitle>Draft, only staff can see this</AlertTitle>
      <AlertDescription>Publish it in the admin to show it to shoppers.</AlertDescription>
    </Alert>
  );
}
