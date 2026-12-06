import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { ArrowUpRegular, CopyRegular } from "@fluentui/react-icons";
import { useText } from "../../hooks/context.ts";
import { useUiStyles } from "../ui-styles.ts";
import {
  describeFilter,
  duplicateFilter,
  type Filter,
  moveFilter,
} from "../../utils/rule-config.ts";

const useStyles = makeStyles({
  item: {
    display: "flex",
    alignItems: "stretch",
    gap: tokens.spacingHorizontalXS,
    paddingRight: tokens.spacingHorizontalSNudge,
  },
  tools: { display: "flex", alignItems: "center" },
  edit: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: tokens.spacingHorizontalS,
    rowGap: tokens.spacingVerticalXXS,
    padding: `${tokens.spacingVerticalMNudge} 14px`,
    border: 0,
    borderRadius: tokens.borderRadiusNone,
    background: "none",
    color: tokens.colorNeutralForeground1,
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":active": { backgroundColor: tokens.colorNeutralBackground1Pressed },
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: `calc(-1 * ${tokens.strokeWidthThick})`,
    },
  },
  tag: {
    padding: `0 ${tokens.spacingHorizontalSNudge}`,
    borderRadius: tokens.borderRadiusMedium,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
  },
  exclude: {
    backgroundColor: tokens.colorPaletteRedBackground2,
    color: tokens.colorPaletteRedForeground2,
  },
  include: {
    backgroundColor: tokens.colorPaletteGreenBackground2,
    color: tokens.colorPaletteGreenForeground2,
  },
  count: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  text: {
    flexBasis: "100%",
    color: tokens.colorNeutralForeground2,
    overflowWrap: "anywhere",
  },
});

export function FilterList({
  filters,
  counts,
  onEdit,
  onChange,
}: {
  filters: Filter[];
  /** How many events each filter decided. */
  counts: number[];
  onEdit: (index: number) => void;
  onChange: (filters: Filter[]) => void;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  if (filters.length === 0) return null;
  return (
    <ul className={ui.card}>
      {filters.map((filter, index) => (
        // Filters have no identity of their own, so their position is their key.
        <li key={index} className={styles.item}>
          <button
            type="button"
            className={styles.edit}
            onClick={() => onEdit(index)}
          >
            <strong>{index + 1}</strong>{" "}
            <span
              className={`${styles.tag} ${filter.action === "exclude" ? styles.exclude : styles.include}`}
            >
              {filter.action === "exclude" ? t.rules.exclude : t.rules.include}
            </span>{" "}
            <span className={styles.count}>
              {t.common.events(counts[index] ?? 0)}
            </span>{" "}
            <span className={styles.text}>{describeFilter(filter, t)}</span>
          </button>
          <div className={styles.tools}>
            <Button
              appearance="subtle"
              icon={<CopyRegular />}
              aria-label={t.rules.duplicateFilter(index + 1)}
              title={t.rules.duplicateFilter(index + 1)}
              onClick={() => {
                onChange(duplicateFilter(filters, index));
                onEdit(index + 1);
              }}
            />
            {index > 0 && (
              <Button
                appearance="subtle"
                icon={<ArrowUpRegular />}
                aria-label={t.rules.moveFilterUp(index + 1)}
                title={t.rules.moveFilterUp(index + 1)}
                onClick={() => onChange(moveFilter(filters, index))}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
