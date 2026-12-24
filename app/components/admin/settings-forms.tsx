import { FormField } from "~/components/form-field";
import type { Database } from "~/lib/database.types";
import { Section } from "./editor-fields";
import { ImageUpload } from "./image-upload";
import { SettingsForm } from "./settings-form";

const SOCIALS = ["instagram", "facebook", "tiktok", "whatsapp"] as const;

type Settings = Database["public"]["Tables"]["store_settings"]["Row"] & { social_links: Record<string, string> };

export function StoreForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="store" submit="Save store details" readOnly={readOnly}>
      {({ errors }) => {
        const field = (name: keyof Settings & string) => ({
          name,
          defaultValue: String(settings[name] ?? ""),
          error: errors[name],
        });
        return (
          <>
            <Section title="Store">
              <FormField label="Store name" required {...field("store_name")} />
              <FormField label="Tagline" {...field("tagline")} />
              <FormField label="Support email" type="email" hint="Customers see this." {...field("support_email")} />
              <FormField
                label="Alert email"
                type="email"
                hint="New order and low stock alerts. Uses the support email when empty."
                {...field("notification_email")}
              />
              <FormField label="Phone" type="tel" {...field("phone")} />
              <FormField label="Order number prefix" hint="Shown before order numbers." {...field("order_prefix")} />
              <FormField
                label="Low stock level"
                type="number"
                inputMode="numeric"
                min={0}
                required
                hint="Plants at or below this count show as running low."
                {...field("low_stock_threshold")}
              />
              <FormField
                label="Minutes to hold stock at checkout"
                type="number"
                inputMode="numeric"
                min={15}
                max={1440}
                required
                hint="Unpaid orders are released after this long."
                {...field("reservation_minutes")}
              />
            </Section>
            <Section title="Social links">
              {SOCIALS.map((network) => (
                <FormField
                  key={network}
                  label={
                    { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp" }[network]
                  }
                  name={network}
                  type="url"
                  placeholder={network === "whatsapp" ? "https://wa.me/27821234567" : "https://"}
                  defaultValue={settings.social_links[network] ?? ""}
                  error={errors[network]}
                />
              ))}
            </Section>
          </>
        );
      }}
    </SettingsForm>
  );
}

export function HomepageForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="homepage" submit="Save homepage" readOnly={readOnly}>
      {({ errors, changed, setUploading }) => (
        <Section title="Homepage">
          <FormField
            label="Announcement bar"
            name="announcement"
            defaultValue={settings.announcement}
            hint="Leave empty to hide it."
            error={errors.announcement}
          />
          <FormField
            label="Heading"
            name="hero_heading"
            defaultValue={settings.hero_heading}
            error={errors.hero_heading}
          />
          <FormField
            label="Text under the heading"
            name="hero_text"
            multiline
            rows={3}
            defaultValue={settings.hero_text}
            error={errors.hero_text}
          />
          <ImageUpload
            label="Main photo"
            name="hero_image_path"
            folder="store"
            defaultValue={settings.hero_image_path}
            onChange={changed}
            onBusy={setUploading}
          />
        </Section>
      )}
    </SettingsForm>
  );
}

export function PickupForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="pickup" submit="Save pickup details" readOnly={readOnly}>
      {({ errors }) => (
        <Section title="Pickup and dispatch">
          <FormField
            label="Dispatch note"
            name="dispatch_note"
            multiline
            rows={2}
            defaultValue={settings.dispatch_note}
            hint="Tells customers when orders go out."
            error={errors.dispatch_note}
          />
          <FormField label="Pickup place" name="pickup_name" defaultValue={settings.pickup_name} />
          <FormField
            label="Pickup address"
            name="pickup_address"
            multiline
            rows={2}
            defaultValue={settings.pickup_address}
          />
          <FormField label="Pickup hours" name="pickup_hours" defaultValue={settings.pickup_hours} />
        </Section>
      )}
    </SettingsForm>
  );
}
