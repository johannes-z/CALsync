import {
  makeStyles,
  mergeClasses,
  Switch,
  tokens,
} from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useText } from "../hooks/context.ts";
import { RowText } from "./ui.tsx";
import { useUiStyles } from "./ui-styles.ts";

export interface CalendarOption {
  id: string;
  name: string;
  /** The account's name. */
  account: string;
  writable: boolean;
  /** As `#rrggbb`. */
  color: string;
}

const useStyles = makeStyles({
  swatch: {
    width: "12px",
    height: "12px",
    borderRadius: tokens.borderRadiusMedium,
    flex: "none",
  },
  row: {
    ":hover": { backgroundColor: tokens.colorTransparentBackground },
    ":active": { backgroundColor: tokens.colorTransparentBackground },
  },
  group: { padding: 0, margin: 0, listStyle: "none" },
  account: {
    display: "block",
    padding: `${tokens.spacingVerticalMNudge} 14px ${tokens.spacingVerticalXXS}`,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    overflowWrap: "anywhere",
  },
  // Between groups, so that each account stands apart.
  divider: {
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
});

/** Calendars in the order given, in runs of the same account. */
export function byAccount(calendars: CalendarOption[]) {
  const groups: { account: string; calendars: CalendarOption[] }[] = [];
  for (const calendar of calendars) {
    const last = groups.at(-1);
    if (last?.account === calendar.account) last.calendars.push(calendar);
    else groups.push({ account: calendar.account, calendars: [calendar] });
  }
  return groups;
}

export function CalendarList({
  calendars,
  hidden,
  onToggle,
  children,
}: {
  calendars: CalendarOption[];
  hidden: string[];
  onToggle: (id: string) => void;
  /** More rows at the end of the list. */
  children?: ReactNode;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  return (
    <ul className={ui.card}>
      {byAccount(calendars).map((group, index) => (
        <li
          key={group.account}
          role="group"
          aria-label={group.account}
          className={index > 0 ? styles.divider : undefined}
        >
          <span aria-hidden className={styles.account}>
            {group.account}
          </span>
          <ul className={styles.group}>
            {group.calendars.map((calendar) => (
              <li
                key={calendar.id}
                className={mergeClasses(ui.row, styles.row)}
              >
                <span
                  aria-hidden
                  className={styles.swatch}
                  style={{ background: calendar.color }}
                />
                <RowText
                  title={calendar.name}
                  secondary={calendar.writable ? undefined : t.common.readOnly}
                />
                <Switch
                  aria-label={t.home.showCalendar(calendar.name)}
                  checked={!hidden.includes(calendar.id)}
                  onChange={() => onToggle(calendar.id)}
                />
              </li>
            ))}
          </ul>
        </li>
      ))}
      {children && <li className={styles.divider}>{children}</li>}
    </ul>
  );
}
