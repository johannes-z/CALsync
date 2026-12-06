import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { DeleteRegular } from "@fluentui/react-icons";
import { useText } from "../../hooks/context.ts";
import { PanelHeader, Segmented } from "../ui.tsx";
import { useUiStyles } from "../ui-styles.ts";
import { AddConditionMenu } from "./add-condition-menu.tsx";
import { ConditionCard } from "./condition-card.tsx";
import type { Filter } from "../../utils/rule-config.ts";

const useStyles = makeStyles({
  join: { color: tokens.colorNeutralForeground3, paddingLeft: "14px" },
  footer: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    paddingTop: tokens.spacingVerticalS,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalSNudge,
  },
});

export function FilterPanel({
  filter,
  index,
  count,
  onChange,
  onDelete,
  onDone,
}: {
  filter: Filter;
  index: number;
  count: number;
  onChange: (filter: Filter) => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const conditions = (conditions: Filter["conditions"]) =>
    onChange({ ...filter, conditions });
  return (
    <div className={ui.panel}>
      <PanelHeader
        title={t.filters.title(index + 1)}
        onBack={onDone}
        backLabel={t.filters.backToRule}
      />
      <div className={styles.field}>
        <span className={ui.label}>{t.filters.matchingEvents}</span>
        <Segmented
          label={t.filters.matchingEvents}
          value={filter.action}
          options={[
            { value: "exclude", label: t.rules.exclude },
            { value: "include", label: t.rules.include },
          ]}
          onChange={(action) => onChange({ ...filter, action })}
        />
      </div>
      <div className={styles.field}>
        <span className={ui.label}>{t.filters.matchesIf}</span>
        <Segmented
          label={t.filters.matchesIf}
          value={filter.match}
          options={[
            { value: "any", label: t.filters.anyCondition },
            { value: "all", label: t.filters.allConditions },
          ]}
          onChange={(match) => onChange({ ...filter, match })}
        />
      </div>
      {filter.conditions.map((condition, position) => (
        // Conditions have no identity of their own, so their position is their key.
        <div key={position} className={ui.panel}>
          {position > 0 && (
            <span className={styles.join}>
              {filter.match === "all" ? t.common.and : t.common.or}
            </span>
          )}
          <ConditionCard
            condition={condition}
            onChange={(changed) =>
              conditions(
                filter.conditions.map((c, i) => (i === position ? changed : c)),
              )
            }
            onRemove={() =>
              conditions(filter.conditions.filter((_, i) => i !== position))
            }
          />
        </div>
      ))}
      <div>
        <AddConditionMenu
          onAdd={(condition) => conditions([...filter.conditions, condition])}
        />
      </div>
      <div className={styles.footer}>
        <span className={`${ui.grow} ${ui.hint}`}>
          {t.filters.decidedBy(count)}
        </span>
        <Button
          appearance="subtle"
          icon={<DeleteRegular />}
          data-tone="danger"
          aria-label={t.filters.delete}
          title={t.filters.delete}
          onClick={onDelete}
        />
        <Button appearance="primary" onClick={onDone}>
          {t.common.done}
        </Button>
      </div>
    </div>
  );
}
