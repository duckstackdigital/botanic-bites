/** The one palette every plant drawing shares. They sit on white cards. */
export const INK = "#1f4232";
export const LEAF = "#4d8a5c";
export const FRESH = "#8fc07c";
export const PALE = "#c9e2b4";
export const DEW = "#fbfef6";
export const BLUSH = "#ea9a90";
export const WINE = "#a33d50";

export type Point = [number, number];
export type Curve = [Point, Point, Point, Point];

const round = (value: number) => Math.round(value * 10) / 10;
export const xy = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** A point on a curve, with the direction pointing away from its left-hand side. */
export function along([a, b, c, d]: Curve, t: number) {
  const u = 1 - t;
  const at = (i: 0 | 1) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i];
  const slope = (i: 0 | 1) => 3 * u * u * (b[i] - a[i]) + 6 * u * t * (c[i] - b[i]) + 3 * t * t * (d[i] - c[i]);
  const length = Math.hypot(slope(0), slope(1)) || 1;
  return { x: at(0), y: at(1), nx: slope(1) / length, ny: -slope(0) / length };
}

export const steps = (count: number, from = 0, to = 1) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / Math.max(1, count - 1));

type Paint = {
  fill?: string;
  stroke?: string;
  w?: number;
  opacity?: number;
  transform?: string;
  clip?: string;
};

const paint = ({ fill, stroke, w, opacity, transform, clip }: Paint) =>
  [
    `fill="${fill ?? "none"}"`,
    stroke && `stroke="${stroke}" stroke-width="${w ?? 2}" stroke-linecap="round" stroke-linejoin="round"`,
    opacity !== undefined && `opacity="${opacity}"`,
    transform && `transform="${transform}"`,
    clip && `clip-path="url(#${clip})"`,
  ]
    .filter(Boolean)
    .join(" ");

export const path = (d: string, style: Paint) => `<path d="${d}" ${paint(style)}/>`;
export const dot = (x: number, y: number, r: number, style: Paint) =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" ${paint(style)}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, style: Paint) =>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${rx}" ry="${ry}" ${paint(style)}/>`;
export const group = (transform: string, ...parts: string[]) => `<g transform="${transform}">${parts.join("")}</g>`;
/** Shapes cut to an outline. The id has to be unique within one drawing. */
export const clipped = (id: string, outline: string, ...parts: string[]) =>
  `<clipPath id="${id}"><path d="${outline}"/></clipPath><g clip-path="url(#${id})">${parts.join("")}</g>`;

export const curve = (c: Curve) => `M${xy(c[0])}C${xy(c[1])} ${xy(c[2])} ${xy(c[3])}`;

/** Pointed teeth standing on a curve. */
export function teeth(
  c: Curve,
  count: number,
  length: number,
  width: number,
  fill: string,
  range: Point = [0.05, 0.95],
) {
  const d = steps(count, ...range)
    .map((t) => {
      const { x, y, nx, ny } = along(c, t);
      // Longest in the middle, like the real thing.
      const reach = length * (0.62 + 0.38 * Math.sin(Math.PI * t));
      const half = width / 2;
      return `M${xy([x - ny * half, y + nx * half])}L${xy([x + nx * reach, y + ny * reach])}L${xy([x + ny * half, y - nx * half])}Z`;
    })
    .join("");
  return path(d, { fill, stroke: fill, w: 1 });
}

/** 1 is the left-hand side of a curve as it is drawn, -1 the right. */
export type Side = 1 | -1;
type Hairs = { range?: Point; sides?: Side[]; drop?: number };

/** Sticky hairs along a leaf, each ending in a drop. */
export function tentacles(
  c: Curve,
  count: number,
  length: number,
  { range = [0, 1], sides = [1, -1], drop = 2.6 }: Hairs = {},
) {
  const hairs: string[] = [];
  const drops: string[] = [];
  steps(count, ...range).forEach((t, index) => {
    for (const side of sides) {
      const { x, y, nx, ny } = along(c, t);
      const reach = length * (index % 2 ? 0.76 : 1);
      // Leaning towards the tip of the leaf keeps them from looking like a comb.
      const tip: Point = [x + side * nx * reach - ny * reach * 0.28, y + side * ny * reach + nx * reach * 0.28];
      hairs.push(`M${xy([x, y])}L${xy(tip)}`);
      drops.push(dot(tip[0], tip[1], drop, { fill: BLUSH }), dot(tip[0] - 0.7, tip[1] - 0.8, 0.9, { fill: DEW }));
    }
  });
  return path(hairs.join(""), { stroke: WINE, w: 1.4 }) + drops.join("");
}

/** The mossy ground every plant stands on, so the set shares one baseline. */
export const ground = (half = 46) =>
  path(`M${80 - half} 146C${80 - half * 0.6} 136 ${80 + half * 0.6} 136 ${80 + half} 146Z`, {
    fill: INK,
    stroke: INK,
    w: 3,
  });
