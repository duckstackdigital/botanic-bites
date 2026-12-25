import { MessageCircle, Phone } from "~/components/icons";
import { Button } from "~/components/ui/button";

/** 082 123 4567 -> 27821234567, the form wa.me needs. */
const whatsappNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "27");

/** Call and WhatsApp, for any customer phone number. */
export function PhoneButtons({ phone }: { phone: string }) {
  if (!phone) return null;
  return (
    <>
      <Button asChild variant="outline">
        <a href={`tel:${phone.replace(/\s/g, "")}`} className="no-underline">
          <Phone aria-hidden />
          Call
        </a>
      </Button>
      <Button asChild variant="outline">
        <a href={`https://wa.me/${whatsappNumber(phone)}`} target="_blank" rel="noreferrer" className="no-underline">
          <MessageCircle aria-hidden />
          WhatsApp
        </a>
      </Button>
    </>
  );
}
