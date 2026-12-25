import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig(({ mode }) => {
  const isDev = mode === "development";
  return {
    worker: {
      name: "botanic-bites",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "./workers/app.ts",
      observability: { enabled: true },
      // Runs the Worker close to the Supabase database, which most pages query more than once.
      placement: { mode: "smart" },
      // Uncomment to serve the live domain (the zone must be on Cloudflare first).
      // domains: ["www.botanicbites.co.za", "botanicbites.co.za"],

      // Email delivery, expired checkouts, abandoned carts and scheduled campaigns.
      triggers: [triggers.scheduled({ schedule: "* * * * *" })],

      env: {
        // Test deploy address. Set back to "https://www.botanicbites.co.za" at switchover.
        SITE_URL: bindings.text(isDev ? "http://localhost:5173" : "https://botanic-bites.duckstackweb.workers.dev"),
        EMAIL_FROM: bindings.text("Botanic Bites <hello@botanicbites.co.za>"),
        // "live" takes real money. "sandbox" uses Payfast's test site.
        // Test deploy: no real money. Set back to (isDev ? "sandbox" : "live") at switchover.
        PAYFAST_MODE: bindings.text("sandbox" as string),
        // Set to "on" once Image Transformations is enabled for the zone in the Cloudflare dashboard.
        IMAGE_TRANSFORMS: bindings.text("off" as string),

        // Values come from .dev.vars locally, and `npm run deploy` uploads .env.production. See .dev.vars.example.
        SUPABASE_URL: bindings.secret(),
        SUPABASE_PUBLISHABLE_KEY: bindings.secret(),
        SUPABASE_SECRET_KEY: bindings.secret(),
        PAYFAST_MERCHANT_ID: bindings.secret(),
        PAYFAST_MERCHANT_KEY: bindings.secret(),
        PAYFAST_PASSPHRASE: bindings.secret(),
        RESEND_API_KEY: bindings.secret(),
        RESEND_WEBHOOK_SECRET: bindings.secret(),

        // Slows down bots on the contact, newsletter and sign-in forms.
        FORM_LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 8, period: 60 } }),
      },
    },
  };
});
