import { index, layout, prefix, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  // Storefront. URLs match Shopify's, so existing links and search results keep working.
  layout("routes/store/layout.tsx", [
    index("routes/store/home.tsx"),
    route("collections", "routes/store/collections.tsx"),
    route("collections/:handle", "routes/store/collection.tsx"),
    route("products/:handle", "routes/store/product.tsx"),
    route("search", "routes/store/search.tsx"),
    route("care-guides", "routes/store/guides.tsx"),
    route("care-guides/:handle", "routes/store/guide.tsx"),
    route("pages/contact", "routes/store/contact.tsx"),
    route("pages/:handle", "routes/store/page.tsx", { id: "store-page" }),
    route("policies/:handle", "routes/store/page.tsx", { id: "store-policy" }),
    route("newsletter/confirm", "routes/store/newsletter-confirm.tsx"),
    route("unsubscribe", "routes/store/unsubscribe.tsx"),

    route("cart", "routes/store/cart.tsx"),
    route("orders/:token", "routes/store/order-status.tsx"),

    // Sign in and account
    route("login", "routes/account/login.tsx"),
    route("register", "routes/account/register.tsx"),
    route("forgot-password", "routes/account/forgot-password.tsx"),
    route("admin-invite", "routes/account/admin-invite.tsx"),
    layout("routes/account/layout.tsx", [
      route("account", "routes/account/overview.tsx"),
      route("account/orders/:number", "routes/account/order.tsx"),
      route("account/addresses", "routes/account/addresses.tsx"),
      route("account/details", "routes/account/details.tsx"),
    ]),

    // Old Shopify addresses, then the 404 page.
    route("*", "routes/store/not-found.tsx"),
  ]),

  // Checkout has its own stripped-down layout.
  layout("routes/checkout/layout.tsx", [
    route("checkout", "routes/checkout/checkout.tsx"),
    route("checkout/pay/:token", "routes/checkout/pay.tsx"),
  ]),

  // Endpoints without a page
  route("auth/confirm", "routes/auth/confirm.ts"),
  route("logout", "routes/auth/logout.ts"),
  route("cart/restore/:id", "routes/store/cart-restore.ts"),
  route("newsletter", "routes/store/newsletter.ts"),
  route("stock-alert", "routes/store/stock-alert.ts"),
  route("webhooks/payfast", "routes/webhooks/payfast.ts"),
  route("webhooks/resend", "routes/webhooks/resend.ts"),
  route("sitemap.xml", "routes/seo/sitemap.ts"),
  route("robots.txt", "routes/seo/robots.ts"),

  // Admin
  ...prefix("admin", [
    layout("routes/admin/layout.tsx", [
      index("routes/admin/dashboard.tsx"),
      route("orders", "routes/admin/orders.tsx"),
      route("orders/:id", "routes/admin/order.tsx"),
      route("products", "routes/admin/products.tsx"),
      route("products/:id", "routes/admin/product.tsx"),
      route("collections", "routes/admin/collections.tsx"),
      route("collections/:id", "routes/admin/collection.tsx"),
      route("inventory", "routes/admin/inventory.tsx"),
      route("discounts", "routes/admin/discounts.tsx"),
      route("discounts/:id", "routes/admin/discount.tsx"),
      route("customers", "routes/admin/customers.tsx"),
      route("customers/:id", "routes/admin/customer.tsx"),
      route("mailroom", "routes/admin/mailroom/campaigns.tsx"),
      route("mailroom/campaigns/:id", "routes/admin/mailroom/campaign.tsx"),
      route("mailroom/subscribers", "routes/admin/mailroom/subscribers.tsx"),
      route("mailroom/automations", "routes/admin/mailroom/automations.tsx"),
      route("mailroom/automations/:key", "routes/admin/mailroom/automation.tsx"),
      route("mailroom/sent", "routes/admin/mailroom/sent.tsx"),
      route("messages", "routes/admin/messages.tsx"),
      route("content", "routes/admin/content.tsx"),
      route("content/:id", "routes/admin/content-page.tsx"),
      route("settings", "routes/admin/settings.tsx"),
      route("media", "routes/admin/media.ts"),
    ]),
  ]),
] satisfies RouteConfig;
