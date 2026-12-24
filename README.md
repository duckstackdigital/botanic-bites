# Botanic Bites

The online store of a South African carnivorous-plant nursery, built to replace Shopify: storefront, checkout,
customer accounts, automated emails, a mailroom for promotional emails, and an admin for products, stock,
orders and discounts.

Moving the live shop across? Follow [docs/switchover.md](docs/switchover.md).

## Stack

| Part                              | Used for                                          |
| --------------------------------- | ------------------------------------------------- |
| React Router 8 (server rendering) | Pages, forms and admin                            |
| Cloudflare Workers                | Hosting and the every-minute job that sends email |
| Supabase                          | Database (Postgres), sign-in and image storage    |
| shadcn/ui on Tailwind CSS 4       | Components and styling                            |
| Payfast                           | Payments                                          |
| Resend                            | Order and marketing email                         |

## Run it on your computer

You need Node 22.22 or newer and Docker (running).

1. Install the packages: `npm install`
2. Start Supabase: `npm run db:start` (the first run downloads its Docker images)
3. Create your settings file: `cp .dev.vars.example .dev.vars`
4. Run `npx supabase status` and copy the publishable key and secret key into `.dev.vars`. The other values
   already work: Payfast's public sandbox credentials, and `RESEND_API_KEY=log`, which prints shop emails to the
   console instead of sending them.
5. Create the tables: `npm run db:reset` (this empties the local database)
6. Load sample products: `npm run import:products -- fixtures/sample-products.csv`
7. Load the care guides and policies from the live shop: `npm run import:content -- https://www.botanicbites.co.za`
8. Give yourself admin access: `npm run admin:grant -- you@example.com`
9. Start the site: `npm run dev`, then open http://localhost:5173

The admin is at http://localhost:5173/admin. Sign in at `/login` with an emailed code. Sign-in emails from the
local Supabase are caught by Mailpit at http://127.0.0.1:55324; nothing leaves your computer.

The every-minute job (emails, campaigns, expired orders) does not run by itself locally. Run it once by opening
http://localhost:5173/cdn-cgi/local/scheduled.

The sample products are for development only. Their descriptions and stock numbers are made up.

## Change the look

Edit [app/theme.css](app/theme.css). It holds every colour, font and the corner radius, and the storefront,
admin and emails all read from it. Keep colours as 6-digit hex values, because emails read them directly.

## Commands

| Command                                | Does                                                      |
| -------------------------------------- | --------------------------------------------------------- |
| `npm run dev`                          | Start the site locally                                    |
| `npm run build`                        | Production build                                          |
| `npm run preview`                      | Serve the production build locally                        |
| `npm run deploy`                       | Deploy to Cloudflare with the values in `.env.production` |
| `npm run typecheck`                    | Check types                                               |
| `npm test`                             | Run the tests                                             |
| `npm run db:test`                      | Run the database tests (needs `db:start`)                 |
| `npm run lint` / `npm run format`      | Check / fix code style                                    |
| `npm run db:start` / `npm run db:stop` | Start / stop the local Supabase                           |
| `npm run db:reset`                     | Rebuild the local database from the migrations            |
| `npm run db:push`                      | Apply new migrations to the linked Supabase project       |
| `npm run db:types`                     | Regenerate `app/lib/database.types.ts`                    |
| `npm run admin:grant -- <email>`       | Give someone admin access (`--role owner` or `staff`)     |
| `npm run db:dev-accounts`              | Create a local test owner and customer to sign in with    |
| `npm run import:products -- <file>`    | Import a Shopify product export                           |
| `npm run import:customers -- <file>`   | Import a Shopify customer export                          |
| `npm run import:content -- <shop url>` | Copy care guides and policies from a Shopify shop         |

The import and admin scripts use `.dev.vars`. To run one against the live database, add
`--env .env.production --yes`. All imports accept `--dry-run`.

## Project map

```
app/
  theme.css            colours, fonts, radius
  app.css              maps the theme to Tailwind
  routes.ts            every URL (storefront URLs match the old Shopify ones)
  routes/              pages and endpoints: store, account, checkout, admin, webhooks
  components/ui        shadcn/ui components
  components/          shared storefront and admin pieces
  lib/                 server code (*.server.ts), formatting, email, payments
workers/app.ts         Worker entry: web requests and the every-minute job
supabase/migrations    database tables, security rules and the checkout logic
supabase/templates     sign-in email templates
supabase/tests         database tests
scripts/               Shopify importers and admin access
fixtures/              sample product export
tests/                 unit tests
cloudflare.config.ts   Worker settings and the list of secrets
```

Conventions for working on the code are in [CLAUDE.md](CLAUDE.md). The most important one: prices, discounts
and stock are decided in the database, never in TypeScript.

## Testing

`npm test` runs the unit tests in `tests/`, including the Shopify export parsing. `npm run db:test` runs the
checkout tests in `supabase/tests/` against the local database. Run `npm run typecheck` and `npm run lint`
before committing.
