/**
 * Imports the Shopify customer export. Nobody is emailed.
 *
 * npm run import:customers -- data/customers_export.csv [--env .env.production --yes] [--dry-run]
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connect, must, run, type ScriptDb } from "../lib/env";
import { type ParsedCustomer, parseCustomersCsv } from "./shopify-customers";

type Counts = Record<"customersAdded" | "customersUpdated" | "addresses" | "subscribed" | "unsubscribed", number>;

/** Adds the customer, or fills in only what is still blank so edits made here survive. */
async function saveCustomer(db: ScriptDb, customer: ParsedCustomer, counts: Counts): Promise<string> {
  const [existing] = must(
    await db.from("customers").select("id, first_name, last_name, phone, tags, shopify_id").eq("email", customer.email),
  );
  if (!existing) {
    const { id } = must(
      await db
        .from("customers")
        .insert({
          email: customer.email,
          first_name: customer.firstName,
          last_name: customer.lastName,
          phone: customer.phone,
          tags: customer.tags,
          shopify_id: customer.shopifyId,
        })
        .select("id")
        .single(),
    );
    counts.customersAdded++;
    return id;
  }
  must(
    await db
      .from("customers")
      .update({
        first_name: existing.first_name || customer.firstName,
        last_name: existing.last_name || customer.lastName,
        phone: existing.phone || customer.phone,
        tags: [...new Set([...existing.tags, ...customer.tags])],
        shopify_id: existing.shopify_id ?? customer.shopifyId,
      })
      .eq("id", existing.id)
      .select("id"),
  );
  counts.customersUpdated++;
  return existing.id;
}

async function saveAddress(db: ScriptDb, customerId: string, customer: ParsedCustomer, counts: Counts) {
  const { address } = customer;
  if (!address) return;
  const existing = must(await db.from("addresses").select("id").eq("customer_id", customerId).limit(1));
  if (existing.length) return;
  must(
    await db
      .from("addresses")
      .insert({
        customer_id: customerId,
        first_name: customer.firstName,
        last_name: customer.lastName,
        phone: address.phone,
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        province: address.province,
        postal_code: address.postalCode,
        is_default: true,
      })
      .select("id"),
  );
  counts.addresses++;
}

/** Writes consent directly rather than through subscribe(), which would send a welcome email. */
async function saveConsent(db: ScriptDb, customer: ParsedCustomer, counts: Counts) {
  const [existing] = must(await db.from("subscribers").select("id, status, source").eq("email", customer.email));
  const consent = { status: "subscribed", consent_at: new Date().toISOString() };

  if (customer.acceptsMarketing) {
    if (!existing) {
      must(
        await db
          .from("subscribers")
          .insert({ ...consent, email: customer.email, first_name: customer.firstName, source: "shopify" })
          .select("id"),
      );
    } else if (existing.status === "pending") {
      must(await db.from("subscribers").update(consent).eq("id", existing.id).select("id"));
    } else {
      // Unsubscribed, bounced and complained people stay that way.
      return;
    }
    counts.subscribed++;
  } else if (existing?.source === "shopify" && existing.status === "subscribed") {
    // They opted out on the old shop after an earlier import.
    must(
      await db
        .from("subscribers")
        .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select("id"),
    );
    counts.unsubscribed++;
  }
}

run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      env: { type: "string" },
      yes: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const file = positionals[0];
  if (!file) throw new Error("Usage: npm run import:customers -- <customers_export.csv> [--dry-run]");

  const { customers, warnings } = parseCustomersCsv(readFileSync(file, "utf8"));

  if (values["dry-run"]) {
    console.log("\nDry run: nothing was written.");
    console.table({
      customers: customers.length,
      "with an address": customers.filter((customer) => customer.address).length,
      "accept marketing": customers.filter((customer) => customer.acceptsMarketing).length,
    });
  } else {
    const { db } = connect(values.env, values.yes);
    const counts: Counts = { customersAdded: 0, customersUpdated: 0, addresses: 0, subscribed: 0, unsubscribed: 0 };
    for (const [index, customer] of customers.entries()) {
      try {
        const id = await saveCustomer(db, customer, counts);
        await saveAddress(db, id, customer, counts);
        await saveConsent(db, customer, counts);
      } catch (error) {
        warnings.push(`${customer.email}: ${(error as Error).message}`);
      }
      if ((index + 1) % 100 === 0) console.log(`  ${index + 1} of ${customers.length} customers`);
    }
    console.log("\nImport finished.");
    console.table(counts);
  }

  console.log(
    "\nShopify does not export passwords. Customers sign in with an emailed code or reset their password,\nand their record links up automatically by email address.",
  );
  if (warnings.length) {
    console.log(`\n${warnings.length} things to check:`);
    for (const warning of warnings) console.log(`  - ${warning}`);
  }
});
