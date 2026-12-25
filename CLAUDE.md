# Botanic Bites

Online store for a South African carnivorous-plant nursery. React Router 8 (framework mode, SSR) on Cloudflare Workers,
Supabase (Postgres, Auth, Storage), shadcn/ui on Tailwind 4, Payfast for payments, Resend for email.

## Where things live

- `app/theme.css`: every colour, font and radius. Change the look here only.
- `app/app.css`: maps the theme to Tailwind utilities, plus `container-page`, `rich-text`, `no-scrollbar`.
- `app/routes.ts`: all URLs. Storefront URLs match the old Shopify ones.
- `app/lib/*.server.ts`: server-only code. `app/lib/context.server.ts` holds the request context keys.
- `app/components/ui`: shadcn/ui components (generated, restyle through the theme).
- `app/components/{store,admin}`: shared pieces of the storefront and admin.
- `supabase/migrations`: schema, security rules, and the checkout engine (`..._checkout_functions.sql`).
- `workers/app.ts`: Worker entry: HTTP requests and the every-minute cron (`app/lib/jobs.server.ts`).

## Rules

- **Money** is whole cents in `*_cents` integer columns. Show it with `formatMoney`, read it with `parseMoney`.
- **Prices, discounts and stock are decided in Postgres** (`quote_cart`, `place_order`, `confirm_payment`). Never recompute them in TypeScript.
- **Stock** changes only through `adjust_stock` (staff) or the order functions, so the ledger stays complete.
- **Orders** change only through `set_fulfilment`, `cancel_order`, `record_refund`, `mark_order_paid`.
- **Emails** are queued in Postgres (`queue_email`) and sent by the outbox job. Request handlers do not call Resend.
- **Two database clients.** `context.get(sessionContext).db` acts as the visitor with row level security: use it for catalogue
  reads, account pages and everything in the admin. `createServiceClient(env)` bypasses security: only for carts, checkout,
  webhooks, jobs, and form endpoints that visitors may write to but not read.
- No Supabase client or key ever reaches the browser. Data goes through loaders and actions.
- Validate every action with zod through `parseForm`, return `{ errors }` keyed by field, show them with `<FormField error>`.
- Rich text is cleaned with `cleanHtml` before saving and shown inside `className="rich-text"`.
- Dates are shown in South African time through `formatDate` / `formatDateTime`.

## Style

- Mobile first: write the phone layout, then add `sm:` / `lg:`. Check at 375px. Touch targets are at least 44px on phones.
- Only theme colours (`bg-primary`, `text-muted-foreground`, `text-highlight`...). No hex values or Tailwind palette colours in components.
- Use shadcn/ui components before writing new ones, and `StoredImage`, `FormField`, `SubmitButton`, `ProductCard` where they fit.
- `highlight` (sale red) is only for sale badges, discounts and offers. Prices stay in the text colour.
- Copy is plain, specific and in sentence case. Buttons say what they do ("Save product"), and the toast repeats it ("Product saved").
- Small files, typed props, no `any`. Comments explain why, not what.

## Commands

`npm run dev`, `npm run typecheck`, `npm test`, `npm run db:test`, `npm run lint`. Setup is in `README.md`.
