import {
  type BrandVariants,
  createDarkTheme,
  createLightTheme,
  type Theme,
} from "@fluentui/react-components";

/** Shades of the logo's violet: #2a1a66 at 40, #6d4aff at 80. */
const brand: BrandVariants = {
  10: "#0b0720",
  20: "#150d37",
  30: "#20144f",
  40: "#2a1a66",
  50: "#3b268c",
  60: "#4c32b2",
  70: "#5c3ed9",
  80: "#6d4aff",
  90: "#7e5fff",
  100: "#8e74ff",
  110: "#9f88ff",
  120: "#b09dff",
  130: "#c1b2ff",
  140: "#d2c6ff",
  150: "#e2dbff",
  160: "#f3f0ff",
};

/** The logo's colors besides the violet in `brand`. */
const INK = "#2a1a66";
const ORANGE = "#e8661e";

const font = "'Segoe UI', 'Segoe UI Variable', system-ui, sans-serif";
const mono = "ui-monospace, Consolas, monospace";

const GREY = /^#([0-9a-f]{2})\1\1$/i;

function inkGrey(grey: string, saturation: number) {
  const lightness = Number.parseInt(grey.slice(1, 3), 16) / 255;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  // HSL at the ink's hue of 252°, which lies between blue and magenta.
  const channels = [chroma * 0.2, 0, chroma].map((offset) =>
    Math.round((lightness - chroma / 2 + offset) * 255),
  );
  return `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Fluent's neutral colors, every one a grey, tinted toward the logo's ink. */
function inked(theme: Theme, saturation: number): Theme {
  const result: Theme = { ...theme };
  for (const [name, value] of Object.entries(theme))
    if (typeof value === "string" && GREY.test(value))
      Object.assign(result, { [name]: inkGrey(value, saturation) });
  return result;
}

export const darkTheme: Theme = {
  ...inked(createDarkTheme(brand), 0.14),
  fontFamilyBase: font,
  fontFamilyMonospace: mono,
  // Lighter than the logo's violet, for 4.5:1 contrast on dark surfaces, as in the logo for dark backgrounds.
  colorBrandForeground1: "#b09dff",
  colorBrandForeground2: "#c1b2ff",
  colorBrandForegroundLink: "#b09dff",
  colorBrandForegroundLinkHover: "#c1b2ff",
  colorBrandForegroundLinkPressed: "#9f88ff",
  colorBrandBackground: "#b09dff",
  colorBrandBackgroundHover: "#c1b2ff",
  colorBrandBackgroundPressed: "#9f88ff",
  colorNeutralForegroundOnBrand: INK,
  colorCompoundBrandBackground: "#b09dff",
  colorCompoundBrandBackgroundHover: "#c1b2ff",
  colorCompoundBrandBackgroundPressed: "#9f88ff",
  colorCompoundBrandStroke: "#b09dff",
  // Marks the current time.
  colorPaletteDarkOrangeBorder2: ORANGE,
};

export const lightTheme: Theme = {
  ...inked(createLightTheme(brand), 0.1),
  fontFamilyBase: font,
  fontFamilyMonospace: mono,
  // The logo's violet, 5.2:1 with white text.
  colorBrandBackground: "#6d4aff",
  colorBrandBackgroundHover: "#5c3ed9",
  colorBrandBackgroundPressed: "#4c32b2",
  colorBrandForeground1: "#6d4aff",
  colorBrandForegroundLink: "#6d4aff",
  colorBrandForegroundLinkHover: "#5c3ed9",
  colorCompoundBrandBackground: "#6d4aff",
  colorCompoundBrandBackgroundHover: "#5c3ed9",
  colorCompoundBrandBackgroundPressed: "#4c32b2",
  colorCompoundBrandStroke: "#6d4aff",
  colorCompoundBrandForeground1: "#6d4aff",
  colorPaletteDarkOrangeBorder2: ORANGE,
};
