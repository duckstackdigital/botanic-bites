import type { CSSProperties, ReactNode } from "react";
import { Body, Button, Column, Container, Head, Hr, Html, Img, Link, Preview, Row, Section, Text } from "react-email";
import type { EmailModel, Section as ModelSection, ProductTile, RenderContext } from "./model";
import { type Inline, paragraphs, parseInline } from "./text";
import { emailTheme } from "./theme";

const { colors, fonts, radius } = emailTheme;

const body: CSSProperties = {
  margin: 0,
  padding: 0,
  backgroundColor: colors.background,
  color: colors.foreground,
  fontFamily: fonts.body,
};
const copy: CSSProperties = { fontSize: "16px", lineHeight: "25px", margin: "0 0 16px" };
const small: CSSProperties = {
  fontSize: "13px",
  lineHeight: "20px",
  margin: "0 0 6px",
  color: colors["muted-foreground"],
};
const link: CSSProperties = { color: colors.brand, textDecoration: "underline" };
const image: CSSProperties = { display: "block", width: "100%", height: "auto", borderRadius: `${radius}px` };
const rule: CSSProperties = { border: 0, borderTop: `1px solid ${colors.border}`, margin: "24px 0" };

function inline(parts: Inline[]): ReactNode[] {
  return parts.map((part, index) => {
    // biome-ignore lint/suspicious/noArrayIndexKey: parsed text never reorders
    if (part.type === "bold") return <strong key={index}>{inline(part.children)}</strong>;
    if (part.type === "link") {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: parsed text never reorders
        <Link key={index} href={part.href} style={link}>
          {part.text}
        </Link>
      );
    }
    return part.text;
  });
}

function Copy({ text, siteUrl, style }: { text: string; siteUrl: string; style: CSSProperties }) {
  return paragraphs(text).map((paragraph, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs never reorder
    <Text key={index} style={style}>
      {paragraph.split("\n").map((line, lineIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines never reorder
        <span key={lineIndex}>
          {lineIndex > 0 && <br />}
          {inline(parseInline(line, siteUrl))}
        </span>
      ))}
    </Text>
  ));
}

function Tile({ product }: { product: ProductTile }) {
  return (
    <>
      {product.imageUrl && (
        <Link href={product.url}>
          <Img src={product.imageUrl} alt={product.title} width="256" style={image} />
        </Link>
      )}
      <Text style={{ ...copy, margin: "8px 0 0", lineHeight: "22px" }}>
        <Link href={product.url} style={{ color: colors.foreground, textDecoration: "none" }}>
          {product.title}
        </Link>
      </Text>
      <Text style={{ ...copy, lineHeight: "22px" }}>
        <strong>{product.price}</strong>
        {product.wasPrice && <s style={{ marginLeft: "6px", color: colors["muted-foreground"] }}>{product.wasPrice}</s>}
      </Text>
    </>
  );
}

function ProductGrid({ products }: { products: ProductTile[] }) {
  const pairs: ProductTile[][] = [];
  for (let index = 0; index < products.length; index += 2) pairs.push(products.slice(index, index + 2));
  return pairs.map((pair) => (
    <Row key={pair[0].url} style={{ tableLayout: "fixed", width: "100%" }}>
      {[0, 1].map((slot) => (
        <Column
          key={slot}
          style={{ width: "50%", verticalAlign: "top", padding: slot === 0 ? "0 6px 0 0" : "0 0 0 6px" }}
        >
          {pair[slot] && <Tile product={pair[slot]} />}
        </Column>
      ))}
    </Row>
  ));
}

function Amount({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const style: CSSProperties = { ...copy, margin: "0 0 4px", fontWeight: strong ? 700 : 400 };
  return (
    <Row>
      <Column>
        <Text style={style}>{label}</Text>
      </Column>
      <Column align="right" style={{ whiteSpace: "nowrap" }}>
        <Text style={style}>{value}</Text>
      </Column>
    </Row>
  );
}

function renderSection(section: ModelSection, siteUrl: string): ReactNode {
  switch (section.type) {
    case "heading":
      return (
        <Text
          role="heading"
          aria-level={1}
          style={{
            fontFamily: fonts.heading,
            fontSize: "24px",
            lineHeight: "32px",
            fontWeight: 500,
            margin: "0 0 16px",
          }}
        >
          {section.text}
        </Text>
      );
    case "text":
      return (
        <Copy
          text={section.text}
          siteUrl={siteUrl}
          style={section.muted ? { ...copy, color: colors["muted-foreground"] } : copy}
        />
      );
    case "image": {
      const picture = <Img src={section.src} alt={section.alt} width="536" style={image} />;
      return (
        <Section style={{ margin: "0 0 16px" }}>
          {section.href ? <Link href={section.href}>{picture}</Link> : picture}
        </Section>
      );
    }
    case "button":
      return (
        <Section style={{ margin: "8px 0 24px", textAlign: "center" }}>
          <Button
            href={section.href}
            style={{
              display: "block",
              boxSizing: "border-box",
              backgroundColor: colors.primary,
              color: colors["primary-foreground"],
              borderRadius: `${radius}px`,
              fontSize: "16px",
              fontWeight: 700,
              lineHeight: "20px",
              padding: "16px 24px",
              textAlign: "center",
              textDecoration: "none",
            }}
          >
            {section.label}
          </Button>
        </Section>
      );
    case "products":
      return <ProductGrid products={section.products} />;
    case "items": {
      // Without any photos there is no point holding a column open for them.
      const photos = section.items.some((item) => item.imageUrl);
      return section.items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: order lines never reorder
        <Row key={index} style={{ marginBottom: "12px" }}>
          {photos && (
            <Column style={{ width: "76px", verticalAlign: "top" }}>
              {item.imageUrl && (
                <Img
                  src={item.imageUrl}
                  alt=""
                  width="64"
                  height="64"
                  style={{ ...image, width: "64px", height: "64px", objectFit: "cover" }}
                />
              )}
            </Column>
          )}
          <Column style={{ verticalAlign: "top" }}>
            <Text style={{ ...copy, margin: 0, lineHeight: "22px" }}>{item.title}</Text>
            <Text style={{ ...small, margin: 0 }}>{item.detail}</Text>
          </Column>
          <Column align="right" style={{ verticalAlign: "top", whiteSpace: "nowrap", paddingLeft: "8px" }}>
            <Text style={{ ...copy, margin: 0, lineHeight: "22px" }}>{item.price}</Text>
          </Column>
        </Row>
      ));
    }
    case "totals":
      return (
        <Section style={{ borderTop: `1px solid ${colors.border}`, paddingTop: "12px", margin: "4px 0 20px" }}>
          {section.rows.map(([label, value]) => (
            <Amount key={label} label={label} value={value} />
          ))}
          <Amount label={section.total[0]} value={section.total[1]} strong />
        </Section>
      );
    case "details":
      return (
        <Section style={{ margin: "0 0 20px" }}>
          <Text style={{ ...copy, margin: "0 0 4px", fontWeight: 700 }}>{section.title}</Text>
          <Copy text={section.lines.join("\n")} siteUrl={siteUrl} style={{ ...copy, margin: 0 }} />
        </Section>
      );
    case "code":
      return (
        <Section
          style={{
            border: `2px dashed ${colors.highlight}`,
            borderRadius: `${radius}px`,
            padding: "16px",
            margin: "0 0 20px",
            textAlign: "center",
          }}
        >
          <Text style={{ ...copy, margin: 0, fontSize: "24px", fontWeight: 700, color: colors.highlight }}>
            {section.code}
          </Text>
          {section.note && <Text style={{ ...small, margin: "4px 0 0" }}>{section.note}</Text>}
        </Section>
      );
    case "divider":
      return <Hr style={rule} />;
  }
}

export function EmailLayout({ model, context }: { model: EmailModel; context: RenderContext }) {
  const { siteUrl, store, unsubscribeUrl } = context;
  return (
    <Html lang="en-ZA" dir="ltr">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
      </Head>
      <Body style={body}>
        {model.preview && <Preview>{model.preview}</Preview>}
        <Container style={{ width: "100%", maxWidth: "600px", margin: "0 auto", padding: "16px 12px" }}>
          <Section style={{ textAlign: "center", padding: "8px 0 16px" }}>
            <Link href={siteUrl}>
              <Img
                // Has its own pale green shape behind it, so the black logo still shows in dark mode.
                src={`${siteUrl}/brand/logo-email.png`}
                alt={store.storeName}
                width="128"
                style={{ display: "inline-block", width: "128px", height: "auto" }}
              />
            </Link>
          </Section>
          <Section style={{ backgroundColor: colors.card, borderRadius: `${radius}px`, padding: "28px 20px 12px" }}>
            {model.sections.map((section, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rendered once, never reordered
              <Section key={index}>{renderSection(section, siteUrl)}</Section>
            ))}
          </Section>
          <Section style={{ textAlign: "center", padding: "20px 12px 8px" }}>
            {model.reason && <Text style={small}>{model.reason}</Text>}
            <Text style={small}>
              {store.storeName}
              {store.pickupAddress && ` · ${store.pickupAddress}`}
            </Text>
            {store.supportEmail && (
              <Text style={small}>
                <Link href={`mailto:${store.supportEmail}`} style={link}>
                  {store.supportEmail}
                </Link>
              </Text>
            )}
            {unsubscribeUrl && (
              <Text style={small}>
                <Link href={unsubscribeUrl} style={link}>
                  Unsubscribe
                </Link>
              </Text>
            )}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
