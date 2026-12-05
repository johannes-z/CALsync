import { makeStyles, tokens } from "@fluentui/react-components";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarList } from "../../components/calendar-list.tsx";
import { useCalendars } from "../../stores/calendars.ts";
import { useNow } from "../../hooks/use-now.ts";
import { useApi, useText } from "../../hooks/context.ts";
import { RuleList } from "../../features/rules/components/rule-list.tsx";
import { calendarNames } from "../../utils/format.ts";
import { RowLink, RowText, SectionTitle } from "../../components/ui.tsx";
import { useUiStyles } from "../../components/ui-styles.ts";
import { relativeTime } from "../../utils/format.ts";

const useStyles = makeStyles({
  ok: { color: tokens.colorBrandForeground1 },
  attention: { color: tokens.colorPaletteMarigoldForeground1 },
  signOut: {
    width: "100%",
    border: 0,
    background: "none",
    font: "inherit",
    cursor: "pointer",
    textAlign: "start",
  },
});

/** The side panel's start: calendars, rules, feeds, history. */
export function HomePanel() {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const api = useApi();
  const now = useNow();
  const { calendars, hidden, toggle } = useCalendars();
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.accounts(),
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api.rules(),
    refetchInterval: 15_000,
  });
  const feeds = useQuery({ queryKey: ["feeds"], queryFn: () => api.feeds() });
  const runs = useQuery({
    queryKey: ["runs"],
    queryFn: () => api.runs(),
    refetchInterval: 30_000,
  });

  const attention =
    accounts.data?.some((account) => account.problem) ||
    rules.data?.some(
      (rule) =>
        rule.lastRun?.status === "failed" || rule.lastRun?.status === "blocked",
    );
  const lastRun = runs.data?.[0];

  return (
    <div className={ui.panel}>
      <div className={ui.header}>
        <h1 className={ui.h1}>{t.common.app}</h1>
        {attention ? (
          <Link to="/history" className={styles.attention}>
            {t.home.needsAttention}
          </Link>
        ) : (
          <span className={styles.ok}>{t.home.upToDate}</span>
        )}
      </div>

      <SectionTitle>{t.common.calendars}</SectionTitle>
      <CalendarList calendars={calendars} hidden={hidden} onToggle={toggle}>
        <RowLink to="/accounts">
          <span className={ui.grow}>{t.accounts.title}</span>
          <span className={ui.side}>{t.home.addOrManage}</span>
        </RowLink>
      </CalendarList>

      <SectionTitle>{t.home.rules}</SectionTitle>
      <RuleList rules={rules.data ?? []} calendars={calendars} />

      <SectionTitle>{t.home.feeds}</SectionTitle>
      <ul className={ui.card}>
        {feeds.data?.map((feed) => (
          <li key={feed.id}>
            <RowLink to="/ical/$feedId" params={{ feedId: feed.id }}>
              <RowText
                title={feed.config.name}
                secondary={calendarNames(feed.config.sources, calendars)}
              />
            </RowLink>
          </li>
        ))}
        <li>
          <RowLink to="/ical/new">
            <RowText title={t.home.newFeed} />
          </RowLink>
        </li>
      </ul>

      <div style={{ height: 6 }} />
      <ul className={ui.card}>
        <li>
          <RowLink to="/history">
            <span className={ui.grow}>{t.home.syncHistory}</span>
            {lastRun && (
              <span className={ui.side} data-testid="relative-time">
                {relativeTime(lastRun.startedAt, now.getTime(), t)}
              </span>
            )}
          </RowLink>
        </li>
        <li>
          <RowLink to="/settings">
            <span className={ui.grow}>{t.settings.title}</span>
          </RowLink>
        </li>
        <li>
          <button
            type="button"
            className={`${ui.row} ${styles.signOut}`}
            onClick={async () => {
              await api.logout();
              location.assign("/");
            }}
          >
            {t.home.signOut}
          </button>
        </li>
      </ul>
    </div>
  );
}
