/** Google Calendar's colors. An event's color ID is its index plus one. */
export const GOOGLE_COLORS = [
  "#7986cb",
  "#33b679",
  "#8e24aa",
  "#e67c73",
  "#f6bf26",
  "#f4511e",
  "#039be5",
  "#616161",
  "#3f51b5",
  "#0b8043",
  "#d50000",
] as const;

type Rgb = [number, number, number];

const channel = (hex: string, at: number) =>
  Number.parseInt(hex.slice(at, at + 2), 16);
const parse = (hex: string): Rgb => [
  channel(hex, 1),
  channel(hex, 3),
  channel(hex, 5),
];
const format = (rgb: Rgb) =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

function mix(from: string, to: string, amount: number) {
  const [[r1, g1, b1], [r2, g2, b2]] = [parse(from), parse(to)];
  const between = (a: number, b: number) => a + (b - a) * amount;
  return format([between(r1, r2), between(g1, g2), between(b1, b2)]);
}

function luminance(hex: string) {
  const linear = (value: number) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = parse(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Turns the other way on a light background in dark mode, as for a pale calendar color. */
function readable(
  base: string,
  target: string,
  background: string,
  start: number,
) {
  const opposite = target === "#ffffff" ? "#000000" : "#ffffff";
  for (const towards of [target, opposite])
    for (let amount = start; amount <= 1; amount += 0.02) {
      const color = mix(base, towards, Math.min(amount, 1));
      if (contrast(color, background) >= 4.5) return color;
    }
  return contrast(target, background) > contrast(opposite, background)
    ? target
    : opposite;
}

export function eventColors(base: string, dark: boolean, past: boolean) {
  const surface = dark ? "#17181a" : "#ffffff";
  const background = mix(
    surface,
    base,
    dark ? (past ? 0.18 : 0.42) : past ? 0.1 : 0.28,
  );
  const color = readable(
    base,
    dark ? "#ffffff" : "#000000",
    background,
    past ? 0.2 : 0.6,
  );
  return { background, color };
}
