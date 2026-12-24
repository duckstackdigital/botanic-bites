/**
 * An email is a list of sections. The same list produces the HTML and the
 * plain-text version, so the two can never drift apart.
 */

export type ProductTile = { title: string; url: string; imageUrl: string | null; price: string; wasPrice?: string };

export type LineItem = { title: string; detail: string; price: string; imageUrl: string | null };

export type Section =
  | { type: "heading"; text: string }
  | { type: "text"; text: string; muted?: boolean }
  | { type: "image"; src: string; alt: string; href?: string }
  | { type: "button"; label: string; href: string }
  | { type: "products"; products: ProductTile[] }
  | { type: "items"; items: LineItem[] }
  | { type: "totals"; rows: [string, string][]; total: [string, string] }
  | { type: "details"; title: string; lines: string[] }
  | { type: "code"; code: string; note: string }
  | { type: "divider" };

export type EmailModel = {
  preview: string;
  sections: Section[];
  /** Why this person is getting the email, shown in the footer. */
  reason?: string;
};

export type EmailStore = {
  storeName: string;
  supportEmail: string;
  pickupName: string;
  pickupAddress: string;
  pickupHours: string;
  dispatchNote: string;
  orderPrefix: string;
};

export type RenderContext = {
  siteUrl: string;
  store: EmailStore;
  /** Set on marketing mail only. */
  unsubscribeUrl?: string;
};
