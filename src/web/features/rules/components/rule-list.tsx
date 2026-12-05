import { Badge } from "@fluentui/react-components";
import type { Rule } from "../../../lib/api.ts";
import type { CalendarOption } from "../../../components/calendar-list.tsx";
import { useText } from "../../../hooks/context.ts";
import { direction, ruleName, ruleStatus } from "../../../utils/format.ts";
import { RowLink, RowText } from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

/** Rules with their direction and status. */
export function RuleList({
  rules,
  calendars,
}: {
  rules: Rule[];
  calendars: CalendarOption[];
}) {
  const ui = useUiStyles();
  const t = useText();
  return (
    <ul className={ui.card}>
      {rules.map((rule) => {
        const status = ruleStatus(rule, t);
        return (
          <li key={rule.id}>
            <RowLink to="/rules/$ruleId" params={{ ruleId: rule.id }}>
              <RowText
                title={ruleName(rule.config, calendars)}
                secondary={
                  rule.config.name.trim()
                    ? direction(rule.config, calendars)
                    : undefined
                }
              />
              {status.tone ? (
                <Badge appearance="tint" color={status.tone} shape="rounded">
                  {status.text}
                </Badge>
              ) : (
                <span className={ui.side}>{status.text}</span>
              )}
            </RowLink>
          </li>
        );
      })}
      <li>
        <RowLink to="/rules/new">
          <RowText title={t.home.newRule} />
        </RowLink>
      </li>
    </ul>
  );
}
