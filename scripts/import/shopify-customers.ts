/** Turns a Shopify customer export into typed customers. Pure: no files, network or database. */
import { PROVINCES } from "~/lib/constants";
import { columns, readCsv, unquote } from "../lib/csv";

const ALIASES = {
  id: ["customer id", "id"],
  firstName: ["first name"],
  lastName: ["last name"],
  email: ["email"],
  marketing: ["accepts email marketing", "accepts marketing"],
  line1: ["default address address1", "address1"],
  line2: ["default address address2", "address2"],
  city: ["default address city", "city"],
  province: ["default address province code", "province code", "default address province", "province"],
  country: ["default address country code", "country code", "default address country", "country"],
  zip: ["default address zip", "zip"],
  addressPhone: ["default address phone"],
  phone: ["phone"],
  orders: ["total orders"],
  tags: ["tags"],
} as const;

const PROVINCE_CODES: Record<string, (typeof PROVINCES)[number]> = {
  EC: "Eastern Cape",
  FS: "Free State",
  GP: "Gauteng",
  GT: "Gauteng",
  KZN: "KwaZulu-Natal",
  NL: "KwaZulu-Natal",
  LP: "Limpopo",
  MP: "Mpumalanga",
  NW: "North West",
  NC: "Northern Cape",
  WC: "Western Cape",
};

export function provinceName(value: string): string | null {
  const text = value.trim();
  const code = text.toUpperCase().replace(/^ZA-/, "");
  return PROVINCE_CODES[code] ?? PROVINCES.find((name) => name.toLowerCase() === text.toLowerCase()) ?? null;
}

export type ParsedAddress = {
  line1: string;
  line2: string;
  city: string;
  province: string;
  postalCode: string;
  phone: string;
};

export type ParsedCustomer = {
  email: string;
  shopifyId: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  tags: string[];
  acceptsMarketing: boolean;
  address: ParsedAddress | null;
};

export function parseCustomersCsv(text: string): { customers: ParsedCustomer[]; warnings: string[] } {
  const csv = readCsv(text);
  const col = columns(csv, ALIASES);
  if (!col.has("email")) throw new Error("This is not a Shopify customer export: the Email column is missing.");

  const warnings: string[] = [];
  const customers = new Map<string, ParsedCustomer>();
  let withoutEmail = 0;
  for (const row of csv.rows) {
    const email = col.get(row, "email").toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      withoutEmail++;
      continue;
    }
    const tags = col
      .get(row, "tags")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    // Order history stays in Shopify; the tag keeps "has bought before" usable for campaigns.
    if (Number(col.get(row, "orders")) > 0) tags.push("ordered-on-shopify");

    const phone = unquote(col.get(row, "phone")) || unquote(col.get(row, "addressPhone"));
    const line1 = col.get(row, "line1");
    const country = col.get(row, "country").toLowerCase();
    let address: ParsedAddress | null = null;
    if (line1) {
      const city = col.get(row, "city");
      const province = provinceName(col.get(row, "province"));
      const inSouthAfrica = !country || country === "za" || country === "south africa";
      if (city && province && inSouthAfrica) {
        address = {
          line1,
          line2: col.get(row, "line2"),
          city,
          province,
          postalCode: unquote(col.get(row, "zip")),
          phone: unquote(col.get(row, "addressPhone")) || phone,
        };
      } else {
        warnings.push(`${email}: address not imported (needs a town and a South African province)`);
      }
    }

    customers.set(email, {
      email,
      shopifyId: unquote(col.get(row, "id")) || null,
      firstName: col.get(row, "firstName"),
      lastName: col.get(row, "lastName"),
      phone,
      tags,
      acceptsMarketing: ["yes", "true"].includes(col.get(row, "marketing").toLowerCase()),
      address,
    });
  }
  if (withoutEmail) warnings.push(`${withoutEmail} rows skipped because they have no email address`);
  return { customers: [...customers.values()], warnings };
}
