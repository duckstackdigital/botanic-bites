import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collectionsFromProducts, mergeCollections } from "../scripts/import/collections";
import { divContents, parseAtom, parsePolicy, prepareBody } from "../scripts/import/shopify-content";
import { parseCustomersCsv, provinceName } from "../scripts/import/shopify-customers";
import { parseProductsCsv } from "../scripts/import/shopify-products";

const CLASSIC = [
  "Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Inventory Tracker,Variant Inventory Qty,Variant Inventory Policy,Variant Price,Variant Compare At Price,Image Src,Image Position,Image Alt Text,Variant Image,Status",
  'flytrap,"Flytrap, red","<p>Bright, ""toothy"".</p>\n<p>Second line, with commas.</p>",Botanic Bites,Venus Flytraps,"red, easy",TRUE,Size,Small,FT-S,100,shopify,3,deny,160.00,200.00,https://cdn.shopify.com/a.jpg?v=1,1,Red trap,,active',
  "flytrap,,,,,,,,Large,FT-L,200,shopify,0,continue,360.00,,https://cdn.shopify.com/b.jpg?v=1,2,,https://cdn.shopify.com/c.jpg?v=2,",
  "flytrap,,,,,,,,,,,,,,,,https://cdn.shopify.com/d.jpg,3,,,",
  "mix,Soil mix,,Botanic Bites,Soil mixes,,TRUE,Title,Default Title,FT-S,500,,0,deny,75,,,,,,active",
].join("\n");

const NEWER = [
  "Title,URL handle,Description,Type,Published on online store,Status,SKU,Option1 name,Option1 value,Price,Compare-at price,Inventory tracker,Inventory quantity,Continue selling when out of stock,Weight value (grams),Product image URL,Image position,Image alt text,Variant image URL,SEO title,SEO description",
  "Sundew,sundew,<h1>Care</h1><script>x()</script>,Tropical Sundews,false,active,'0012,Title,Default Title,90.50,,shopify,7,true,50,https://cdn.shopify.com/s.jpg,1,A sundew,,Buy a sundew,Sticky leaves",
  "Pinguicula,pinguicula,,Butterworts,true,active,,Title,Default Title,,,,,false,,,,,,,",
].join("\n");

describe("product export", () => {
  const { products, warnings } = parseProductsCsv(CLASSIC);
  const [flytrap, mix] = products;

  it("reads variants", () => {
    expect(flytrap?.optionNames).toEqual(["Size"]);
    expect(flytrap?.variants.map((v) => [v.title, v.priceCents, v.quantity])).toEqual([
      ["Small", 16000, 3],
      ["Large", 36000, 0],
    ]);
    expect(flytrap?.variants[0]).toMatchObject({ compareAtCents: 20000, allowBackorder: false, trackInventory: true });
    expect(flytrap?.variants[1]?.allowBackorder).toBe(true);
  });

  it("collects images from extra rows and variant images", () => {
    expect(flytrap?.images.map((image) => [image.src, image.position])).toEqual([
      ["https://cdn.shopify.com/a.jpg?v=1", 1],
      ["https://cdn.shopify.com/b.jpg?v=1", 2],
      ["https://cdn.shopify.com/d.jpg", 3],
      ["https://cdn.shopify.com/c.jpg?v=2", 4],
    ]);
  });

  it("keeps quoted HTML with newlines and commas", () => {
    expect(flytrap?.title).toBe("Flytrap, red");
    expect(flytrap?.descriptionHtml).toContain('Bright, "toothy"');
    expect(flytrap?.descriptionHtml).toContain("<p>Second line, with commas.</p>");
    expect(flytrap?.tags).toEqual(["red", "easy"]);
  });

  it("treats Default Title as a product without options", () => {
    expect(mix?.optionNames).toEqual([]);
    expect(mix?.variants).toHaveLength(1);
    expect(mix?.variants[0]).toMatchObject({ optionValues: [], title: "Default", trackInventory: false });
  });

  it("warns about duplicate SKUs and missing images", () => {
    expect(mix?.variants[0]?.sku).toBeNull();
    expect(warnings.join("\n")).toMatch(/duplicate SKU/);
    expect(warnings).toContain("mix: no image");
  });

  it("drops search texts that only copy the product", () => {
    const seoOf = (title: string, description: string) => {
      const file = NEWER.replace("Buy a sundew,Sticky leaves", `${title},${description}`);
      const { seoTitle, seoDescription } = parseProductsCsv(file).products[0] ?? {};
      return [seoTitle, seoDescription];
    };
    expect(seoOf("Sundew - Botanic Bites", "Sticky leaves")).toEqual([null, "Sticky leaves"]);
    expect(seoOf("Buy a sundew - Botanic Bites", "Sticky ".repeat(60))).toEqual(["Buy a sundew - Botanic Bites", null]);
  });

  it("reads the newer header names", () => {
    const parsed = parseProductsCsv(NEWER);
    const [sundew, butterwort] = parsed.products;
    expect(sundew).toMatchObject({
      handle: "sundew",
      status: "draft",
      seoTitle: "Buy a sundew",
      descriptionHtml: "<h2>Care</h2>",
    });
    expect(sundew?.variants[0]).toMatchObject({
      sku: "0012",
      priceCents: 9050,
      quantity: 7,
      allowBackorder: true,
      weightGrams: 50,
    });
    expect(sundew?.images).toHaveLength(1);
    expect(butterwort?.status).toBe("draft");
    expect(parsed.warnings.join("\n")).toMatch(/no price/);
  });

  it("keeps unlisted products out of the shop's lists", () => {
    const csv =
      "Handle,Title,Published,Variant Price,Status\nkronos,Kronos,true,220.00,unlisted\nfree,Free,true,,unlisted";
    expect(parseProductsCsv(csv).products.map((product) => product.status)).toEqual(["unlisted", "draft"]);
  });

  it("parses the sample catalogue without missing prices or images", () => {
    const sample = parseProductsCsv(readFileSync("fixtures/sample-products.csv", "utf8"));
    expect(sample.products).toHaveLength(20);
    expect(sample.warnings).toEqual([]);
  });
});

describe("customer export", () => {
  it("maps province codes", () => {
    expect(["GP", "GT", "WC", "KZN", "NL", "EC", "FS", "LP", "MP", "NW", "NC"].map(provinceName)).toEqual([
      "Gauteng",
      "Gauteng",
      "Western Cape",
      "KwaZulu-Natal",
      "KwaZulu-Natal",
      "Eastern Cape",
      "Free State",
      "Limpopo",
      "Mpumalanga",
      "North West",
      "Northern Cape",
    ]);
    expect(provinceName("western cape")).toBe("Western Cape");
    expect(provinceName("CA")).toBeNull();
  });

  it("reads consent, address and order history", () => {
    const { customers } = parseCustomersCsv(
      [
        "Customer ID,First Name,Last Name,Email,Accepts Email Marketing,Default Address Address1,Default Address City,Default Address Province Code,Default Address Zip,Phone,Total Orders,Tags",
        "'123,Sam,Nel,Sam@Example.com,yes,1 Fern St,Pretoria,GP,'0081,'+27820000000,2,vip",
        ",No,Email,,no,,,,,,0,",
      ].join("\n"),
    );
    expect(customers).toEqual([
      expect.objectContaining({
        email: "sam@example.com",
        shopifyId: "123",
        acceptsMarketing: true,
        tags: ["vip", "ordered-on-shopify"],
        address: expect.objectContaining({ province: "Gauteng", postalCode: "0081" }),
      }),
    ]);
  });
});

describe("shop content", () => {
  it("reads guides from the feed", () => {
    const [guide] = parseAtom(
      '<feed><entry><published>2026-09-01T19:54:35+02:00</published><link rel="alternate" type="text/html" href="https://shop.test/blogs/news/sundew-care"/><title>Care &amp; feeding</title><summary type="html"><![CDATA[Short intro.<p><a class="read-more" href="#">More</a></p>]]></summary><content type="html"><![CDATA[<p>Body</p>]]></content></entry></feed>',
    );
    expect(guide).toMatchObject({ handle: "sundew-care", title: "Care & feeding", excerpt: "Short intro." });
    expect(guide?.bodyHtml).toBe("<p>Body</p>");
  });

  it("extracts a policy body with nested divs", () => {
    const html =
      '<div class="shopify-policy__container"><div class="shopify-policy__title"><h1>Refund policy</h1></div><div class="shopify-policy__body"><div class="rte"><p>Text</p></div></div></div><div>footer</div>';
    expect(divContents(html, "shopify-policy__body")).toBe('<div class="rte"><p>Text</p></div>');
    expect(parsePolicy(html, "refund-policy")?.title).toBe("Refund policy");
  });

  it("rewrites links to the old shop", () => {
    const html =
      '<a href="https://www.shop.co.za/blogs/news/x">a</a><a href="https://shop.co.za/products/y">b</a><a href="https://other.com/blogs/news">c</a>';
    expect(prepareBody(html, "https://www.shop.co.za")).toBe(
      '<a href="/care-guides/x">a</a><a href="/products/y">b</a><a href="https://other.com/blogs/news">c</a>',
    );
  });
});

describe("collections", () => {
  const product = (title: string, type = "") => {
    const [parsed] = parseProductsCsv(CLASSIC).products;
    return { ...(parsed as NonNullable<typeof parsed>), handle: title.toLowerCase(), title, type };
  };
  const placed = (...titles: string[]) =>
    collectionsFromProducts(titles.map((title) => product(title))).map(({ handle }) => handle);

  it("reads the plant from its name when there is no Type", () => {
    expect(placed("Sarracenia Leucophylla", "S. Maroon", "Trumpet Pitcher-S.Voldemort")).toEqual([
      "trumpet-pitcher-plants",
    ]);
    expect(placed('Venus Flytrap "Jaws"', "N. Khasiana", "Standard Carnivorous Plant Mix")).toEqual([
      "venus-flytraps",
      "tropical-pitcher-plants",
      "substrates",
    ]);
    expect(placed("Cape Classics Pack", "D. Pulchella x Ommissa")).toEqual([]);
  });

  it("uses the Type when there is one", () => {
    expect(collectionsFromProducts([product("Sarracenia seeds", "Seeds")])).toMatchObject([{ handle: "seeds" }]);
  });

  it("fills a collection the live shop would not read, and keeps the ones it did", () => {
    const live = (handle: string, products: string[]) => ({
      handle,
      title: handle,
      descriptionHtml: "",
      position: 0,
      products,
    });
    const merged = mergeCollections(
      [product("S. Maroon"), product("D. Binata")],
      [live("trumpet-pitcher-plants", []), live("temperate-sundews", ["d. binata"])],
    );
    expect(merged.map(({ products }) => products)).toEqual([["s. maroon"], ["d. binata"]]);
  });
});
