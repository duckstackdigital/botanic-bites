import { SpotIcon } from "~/components/spot-icon";
import { StoredImage } from "~/components/stored-image";
import { cn } from "~/lib/utils";

type Props = {
  firstName: string;
  email: string;
  pickup: boolean;
  /** When orders are sent, from the shop settings. */
  dispatchNote: string;
  plants: { id: string; title: string; image_path: string | null }[];
};

/** Shown once the payment is through: the plants first, then what happens to them next. */
export function ThankYou({ firstName, email, pickup, dispatchNote, plants }: Props) {
  const steps = pickup
    ? ["We'll email you when it's ready to collect.", "Bring your order number when you come by."]
    : [
        dispatchNote,
        "We'll email you a tracking number when it ships.",
        "Open the box as soon as it arrives. If anything is damaged, send us photos within 12 hours of delivery.",
      ];
  return (
    <div className="grid gap-8">
      <div className="flex items-center gap-4">
        <SpotIcon name="check" className="size-16" />
        <h1 className="text-3xl font-medium">Thank you, {firstName}</h1>
      </div>
      <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {plants.map((plant) => (
          <li key={plant.id} className={cn("shrink-0", plants.length === 1 ? "w-56" : "w-36 sm:w-44")}>
            <StoredImage
              path={plant.image_path}
              alt={plant.title}
              sizes="14rem"
              className="aspect-[3/4] w-full rounded-lg"
            />
          </li>
        ))}
      </ul>
      <div className="max-w-prose">
        <h2 className="text-lg font-medium">What happens next</h2>
        <ol className="mt-3 grid list-decimal gap-2 pl-5">
          {steps.filter(Boolean).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="text-muted-foreground mt-4">We've emailed a confirmation to {email}.</p>
      </div>
    </div>
  );
}
