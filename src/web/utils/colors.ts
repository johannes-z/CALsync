/** Calendar and event colors. Events are drawn in shades of their calendar's color. */

/** Google Calendar's colors. Event colors use them by their ID minus one. */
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
];

type Rgb = [number, number, number];

const parse = (hex: string): Rgb =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const format = (rgb: Rgb) =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/** `amount` of the way from `from` to `to`. */
function mix(from: string, to: string, amount: number) {
  const [a, b] = [parse(from), parse(to)];
  return format(a.map((value, i) => value + (b[i]! - value) * amount) as Rgb);
}

function luminance(hex: string) {
  const [r, g, b] = parse(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The first shade of `base` towards `target`, from `start`, that is readable on `background`.
 * On a light background in dark mode, as for a pale calendar color, it turns the other way.
 */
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

/** An event's background and text, in shades of its calendar's color. Past events are fainter. */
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
