import { makeStyles, tokens } from "@fluentui/react-components";

/** Wide enough for the side panel (376px) beside the calendar (640px), with the page's gutters. */
export const WIDE = "@media (min-width: 1064px)";

export const useUiStyles = makeStyles({
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalMNudge,
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalMNudge,
    padding: `${tokens.spacingVerticalMNudge} ${tokens.spacingHorizontalXXS}`,
  },
  h1: {
    flex: 1,
    margin: 0,
    fontSize: tokens.fontSizeBase500,
    lineHeight: tokens.lineHeightBase500,
    fontWeight: tokens.fontWeightSemibold,
    // One line. Names such as email addresses have no place to break well.
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  back: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "44px",
    height: "44px",
    margin: "-6px 0 -6px -10px",
    borderRadius: tokens.borderRadiusMedium,
    color: tokens.colorNeutralForeground1,
    border: 0,
    background: "none",
    cursor: "pointer",
    fontSize: tokens.fontSizeBase500,
    ":hover": { backgroundColor: tokens.colorSubtleBackgroundHover },
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
    },
  },
  h2: {
    margin: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXXS} 0`,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightSemibold,
  },
  card: {
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    padding: 0,
    margin: 0,
    listStyle: "none",
    // Rows fill the card to its border, also when hovered.
    overflow: "hidden",
  },
  padded: {
    padding: "14px",
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalM,
    minHeight: "44px",
    padding: `${tokens.spacingVerticalSNudge} 14px`,
    boxSizing: "border-box",
    color: tokens.colorNeutralForeground1,
    textDecorationLine: "none",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":active": { backgroundColor: tokens.colorNeutralBackground1Pressed },
    // Inside, as the card cuts off what is outside.
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: `calc(-1 * ${tokens.strokeWidthThick})`,
    },
  },
  grow: { flex: 1, minWidth: 0 },
  block: { display: "block", overflowWrap: "anywhere" },
  secondary: {
    display: "block",
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
  hint: { color: tokens.colorNeutralForeground3, margin: 0 },
  side: { color: tokens.colorNeutralForeground3, textAlign: "right" },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
    alignItems: "center",
  },
  segmented: {
    display: "inline-flex",
    alignSelf: "flex-start",
    flexWrap: "wrap",
    borderRadius: tokens.borderRadiusMedium,
    overflow: "hidden",
    // Set into the page, with the chosen option raised.
    backgroundColor: tokens.colorNeutralBackground3,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  segment: {
    minHeight: "40px",
    padding: `${tokens.spacingVerticalS} 11px`,
    border: 0,
    borderRadius: tokens.borderRadiusNone,
    backgroundColor: tokens.colorTransparentBackground,
    color: tokens.colorNeutralForeground2,
    font: "inherit",
    fontSize: tokens.fontSizeBase300,
    cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground3Hover },
    ":active": { backgroundColor: tokens.colorNeutralBackground3Pressed },
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: `calc(-1 * ${tokens.strokeWidthThick})`,
    },
  },
  segmentOn: {
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorBrandForeground1,
    fontWeight: tokens.fontWeightSemibold,
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":active": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  label: { color: tokens.colorNeutralForeground2 },
});
