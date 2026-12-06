import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import type { CSSProperties } from "react";
import { useDark, useText } from "../../../hooks/context.ts";
import { eventColors } from "../../../utils/colors.ts";
import { isPast } from "../../../utils/dates.ts";
import { clock, type ShownEvent } from "../utils/shown.ts";

const useStyles = makeStyles({
  chip: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    border: `${tokens.strokeWidthThin} solid ${tokens.colorTransparentStroke}`,
    borderRadius: tokens.borderRadiusMedium,
    padding: `${tokens.spacingVerticalXXS} 7px`,
    font: "inherit",
    fontSize: "13px",
    lineHeight: "17px",
    textAlign: "start",
    overflow: "hidden",
    cursor: "pointer",
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: tokens.strokeWidthThin,
    },
  },
  block: {
    position: "absolute",
    borderRadius: tokens.borderRadiusMedium,
    padding: `3px ${tokens.spacingHorizontalS}`,
  },
  past: { textDecorationLine: "line-through" },
  excluded: {
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground3,
    border: `${tokens.strokeWidthThin} dashed ${tokens.colorNeutralStroke1}`,
  },
  copied: {
    border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandStroke1}`,
  },
  title: {
    display: "block",
    fontWeight: tokens.fontWeightSemibold,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  line: {
    display: "block",
    fontSize: tokens.fontSizeBase200,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
});

export function EventChip({
  event,
  now,
  onSelect,
  style,
  block,
  showTime,
}: {
  event: ShownEvent;
  now: Date;
  onSelect: (id: string) => void;
  style?: CSSProperties;
  /** Positioned in the week's time grid. */
  block?: boolean;
  /** Shows the start time before the title, as the month view does. */
  showTime?: boolean;
}) {
  const styles = useStyles();
  const t = useText();
  const dark = useDark();
  const past = isPast(event, now);
  const time = event.allDay
    ? t.calendar.allDay
    : t.calendar.timeRange(
        clock(new Date(event.start)),
        clock(new Date(event.end)),
      );
  return (
    <button
      type="button"
      className={mergeClasses(
        styles.chip,
        block && styles.block,
        past && styles.past,
        event.copied && styles.copied,
        event.excluded && styles.excluded,
      )}
      style={{
        ...(event.excluded ? {} : eventColors(event.color, dark, past)),
        ...style,
      }}
      data-past={past}
      data-excluded={!!event.excluded}
      onClick={() => onSelect(event.id)}
    >
      <span className={styles.title}>
        {showTime && !event.allDay ? `${clock(new Date(event.start))} ` : ""}
        {event.title}
      </span>
      {block && <span className={styles.line}>{event.note ?? time}</span>}
      {!block && event.note && (
        <span className={styles.line}>{event.note}</span>
      )}
    </button>
  );
}
