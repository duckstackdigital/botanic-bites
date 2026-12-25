# Moving Botanic Bites off Shopify

Work through these in order. Nothing changes for your customers until step 10, so you can take your time with
steps 1 to 9 while Shopify keeps selling.

Commands are typed in a terminal, inside the project folder. Run `npm install` there once first.

## 1. Create the Supabase project (database, sign-in, images)

1. At [supabase.com](https://supabase.com), create a project in the region nearest South Africa that is offered.
   Save the database password somewhere safe.
2. Choose the **Pro** plan, so the project is not paused when it is quiet.
3. Connect this folder to it and create the tables:

   ```sh
   npx supabase login
   npx supabase link
   npm run db:push
   ```

4. Set up sign-in emails, once step 2 is done. The settings are in `supabase/config.jsonc` under `remotes` (change
   `project_id` there if you use another project). This applies them, using the Resend key in `.env.production`, and
   shows what will change before it does:

   ```sh
   RESEND_API_KEY="$(grep '^RESEND_API_KEY=' .env.production | cut -d= -f2-)" npx supabase config push
   ```

## 2. Set up Resend (email)

The free plan sends 100 emails a day and 3,000 a month. Order emails, sign-in codes and newsletters all count
towards it, one for each person. A newsletter to more people than that goes out over several days and can use up
the day's allowance, so move to **Pro** before sending to a long list. Shop emails that hit the limit wait and go
out later; sign-in codes do not wait.

1. Create an account at [resend.com](https://resend.com).
2. Add `botanicbites.co.za` as a sending domain and add the DNS records Resend shows you where the domain's DNS
   is managed (GoDaddy). Wait until it says **Verified**. Add the records as new ones: your inbox is with Zoho,
   so leave its MX and SPF records as they are.
3. Create an API key with **Sending access**. Put it in `.env.production` as `RESEND_API_KEY` (step 4 explains
   the file), then check that an email arrives:

   ```sh
   npm run email:test -- you@example.com
   ```

4. Once the site is on your domain, add a webhook pointing to `https://www.botanicbites.co.za/webhooks/resend` for the delivered, opened, clicked,
   bounced and complained events, and copy its signing secret into `.env.production` as `RESEND_WEBHOOK_SECRET`,
   then deploy again. For open and click numbers in the mailroom, also turn on open and click tracking for the domain.

The sender address is `EMAIL_FROM` in `cloudflare.config.ts`.

## 3. Set up Payfast (payments)

1. In Payfast, under **Settings > Integration**, note your merchant ID and merchant key, and set a passphrase.
2. Test with Payfast's **sandbox** first (step 9), where no real money moves. Create your own free account at
   [sandbox.payfast.co.za](https://sandbox.payfast.co.za) and set a passphrase there, so the tests work the same
   way as live payments.

## 4. Put the site on Cloudflare

1. Create a Cloudflare account. The **Workers Paid** plan is recommended: building pages on the server and
   sending scheduled email can go over the free plan's processing-time limits.
2. Sign in: `npx cf auth login`
3. Copy `.dev.vars.example` to `.env.production` (if you do not have it from step 2) and fill in the live values:

   | Name                       | Where to find it                       |
   | -------------------------- | -------------------------------------- |
   | `SUPABASE_URL`             | Supabase > Project Settings > API Keys |
   | `SUPABASE_PUBLISHABLE_KEY` | the same page                          |
   | `SUPABASE_SECRET_KEY`      | the same page                          |
   | `PAYFAST_MERCHANT_ID`      | Payfast (sandbox values while testing) |
   | `PAYFAST_MERCHANT_KEY`     | Payfast                                |
   | `PAYFAST_PASSPHRASE`       | Payfast                                |
   | `RESEND_API_KEY`           | Resend                                 |
   | `RESEND_WEBHOOK_SECRET`    | Resend, on the webhook                 |

   This file holds secrets. It is ignored by git; never email or share it.

4. For testing, edit `cloudflare.config.ts`: set `PAYFAST_MODE` to `"sandbox"`, and set `SITE_URL` to the test
   address Cloudflare gives the site (it ends in `workers.dev`; you see it after the first deploy, so deploy
   once, change `SITE_URL`, and deploy again). `SITE_URL` matters: Payfast reports payments to it, and while it
   is your real domain those reports would go to Shopify.
5. Deploy: `npm run deploy`
6. Your own domain comes later (step 10): the domain must be added to Cloudflare, then you uncomment the
   `domains` line in `cloudflare.config.ts` and deploy again.
7. Optional: enable **Image Transformations** for the domain in the Cloudflare dashboard, set `IMAGE_TRANSFORMS`
   to `"on"` and deploy. Visitors then get photos sized for their screen.

## 5. Move your products

1. In Shopify admin: **Products > Export > All products > Plain CSV file > Export products**. A large export is
   emailed to you.
2. Make a folder called `data` in the project and save the file there as `products_export.csv`. The folder is
   never committed to git.
3. Check it without writing anything:

   ```sh
   npm run import:products -- data/products_export.csv --dry-run
   ```

4. Read the warnings and fix what you can in Shopify, then export again if you changed anything.
5. Import:

   ```sh
   npm run import:products -- data/products_export.csv --env .env.production --yes --collections-from https://www.botanicbites.co.za
   ```

Notes:

- `--collections-from` reads which plants are in which collection from your live shop, because the export does
  not include collections. If the shop refuses those requests, the product's **Type** or name is used instead, such as
  "Venus Flytrap" or "Sarracenia". Bundles and unusual plants may need placing by hand in **Admin > Collections**.
- Shopify may leave stock quantities out of this file, for example when you have more than one location. The
  importer warns you; set stock in **Admin > Inventory**.
- Reading the collections is slow: Shopify can ask for a minute's wait between pages. Products are saved first, so
  you can open the shop while it runs.
- **Unlisted** products stay unlisted: they open with their link, but are not in lists, search or the sitemap.
- Search titles and photo descriptions that only repeat the product's name are left empty, and so are search
  descriptions over 320 characters. The shop fills these in from the product.
- A product with a missing price is saved as a draft.
- Running the import again is safe, but it replaces titles, descriptions, prices and stock with what is in the
  file, overwriting edits and sales made in the new shop. Do your editing after the last import (step 10).

## 6. Move your customers

In Shopify admin: **Customers > Export > All customers > Plain CSV file**. Save it as
`data/customers_export.csv`, then:

```sh
npm run import:customers -- data/customers_export.csv --dry-run
npm run import:customers -- data/customers_export.csv --env .env.production --yes
```

Only people who accepted email marketing are subscribed, and nobody is emailed. Passwords cannot be exported
from Shopify: customers sign in with an emailed code or reset their password, and their record links up by email.

This file holds personal information. Delete it once you have finished the switch.

## 7. Copy your care guides and policies

While the old shop is still on your domain:

```sh
npm run import:content -- https://www.botanicbites.co.za --env .env.production --yes
```

Check each page afterwards, especially the privacy policy and terms: they may mention Shopify. Pages you edit in
the new admin are not overwritten by a later import (unless you add `--force`).

## 8. Give yourself admin access

```sh
npm run admin:grant -- you@example.com --role owner --env .env.production --yes
```

Then sign in at `/login` with the emailed code and open `/admin`. Check **Settings** (contact details, pickup
address), delivery prices and discounts. Discounts are not imported: recreate the ones you still want.

## 9. Place test orders

1. **Sandbox:** with `PAYFAST_MODE` set to `"sandbox"` and sandbox credentials, buy something on the test
   address. Check that the order shows as paid in the admin, the confirmation email arrives, and stock went down.
2. **Real:** put your real Payfast details in `.env.production`, set `PAYFAST_MODE` back to `"live"`, deploy, and
   place one small real order. Refund it in Payfast and record the refund on the order.

## 10. Switch over

Choose a quiet time.

1. Stop selling on Shopify (for example, turn on the storefront password), and fulfil or note any open orders.
2. Export products and customers once more and run both imports again, so stock and customers are final.
3. So order numbers carry on, find your last Shopify order number and run this in the Supabase **SQL editor**,
   replacing `1234` with it (the number only, no `#`):

   ```sql
   select setval('order_number_seq', 1234);
   ```

4. In `cloudflare.config.ts`: set `SITE_URL` back to `https://www.botanicbites.co.za`, confirm `PAYFAST_MODE` is
   `"live"`, and uncomment the `domains` line. In `supabase/config.jsonc`, set
   `site_url` and `additional_redirect_urls` under `remotes` to the same address, then run the command from step 1.4
   again.
5. Point the domain at Cloudflare (add it to your Cloudflare account and follow its DNS instructions, keeping
   your email records), then `npm run deploy`.
6. Visit the site on your phone, place one more small order and check the email.

## 11. After launch

- In **Google Search Console**, submit `https://www.botanicbites.co.za/sitemap.xml`.
- The old shop had a **Meta (Facebook) pixel, product catalogue and domain verification**. The new shop does not
  include these. If you advertise on Facebook or Instagram, or sell through their shop features, they need to be
  set up separately.
- Export your order history before closing Shopify: **Orders > Export > All orders**. It is not imported into the
  new shop, so keep the file safe for your records.
- Keep Shopify on a cheap or paused plan until you have that history and are happy, then cancel.

## If something goes wrong

Until you cancel Shopify you can go back. Point the domain's DNS records back to Shopify (write down what they
were before step 10), and remove the storefront password. Orders already taken on the new shop stay in its admin
and Supabase: fulfil them from there, and adjust Shopify's stock for what you sold. Do not delete the Supabase
project.
