import { hasText } from "../../lib/i18n.ts";
import {
  Button,
  Input,
  makeStyles,
  mergeClasses,
  Select,
  tokens,
} from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import { useText } from "../../hooks/context.ts";
import { Segmented } from "../ui.tsx";
import { useUiStyles } from "../ui-styles.ts";
import {
  type Condition,
  CONDITION_FIELDS,
  isValidRegex,
  OPERATORS,
} from "../../utils/rule-config.ts";

const useStyles = makeStyles({
  card: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalMNudge} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalM} 14px`,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  head: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
  inputs: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
    alignItems: "center",
    paddingRight: tokens.spacingHorizontalSNudge,
  },
  value: { flex: "1 1 160px", minWidth: 0 },
  mono: { fontFamily: tokens.fontFamilyMonospace },
  hint: {
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
  bad: { color: tokens.colorPaletteRedForeground1 },
});

export function ConditionCard({
  condition,
  onChange,
  onRemove,
}: {
  condition: Condition;
  onChange: (condition: Condition) => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const ui = useUiStyles();
  const t = useText();
  const field = CONDITION_FIELDS[condition.field];
  const label = t.filters.fields[condition.field];
  const update = (changes: Record<string, unknown>) =>
    onChange({ ...condition, ...changes } as Condition);
  const isRegex =
    "op" in condition &&
    (condition.op === "regex" || condition.op === "notRegex");
  const bad =
    isRegex &&
    "value" in condition &&
    typeof condition.value === "string" &&
    !isValidRegex(condition.value);

  const operator =
    "op" in condition ? (
      <Select
        aria-label={t.filters.comparison(label)}
        value={condition.op}
        onChange={(_, data) => update({ op: data.value })}
      >
        {OPERATORS[field.kind].map((op) => (
          <option key={op} value={op}>
            {t.filters.ops[op]}
          </option>
        ))}
      </Select>
    ) : null;

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <strong className={ui.grow}>{label}</strong>
        <Button
          appearance="subtle"
          size="small"
          icon={<DismissRegular />}
          aria-label={t.filters.removeCondition(label)}
          onClick={onRemove}
        />
      </div>
      <div className={styles.inputs}>
        {operator}
        {"values" in condition && (
          <div
            role="group"
            aria-label={t.filters.value(label)}
            className={ui.segmented}
          >
            {field.options?.map((option) => {
              const on = condition.values.includes(option);
              return (
                <button
                  key={option}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className={mergeClasses(ui.segment, on && ui.segmentOn)}
                  onClick={() =>
                    update({
                      values: on
                        ? condition.values.filter((value) => value !== option)
                        : [...condition.values, option],
                    })
                  }
                >
                  {hasText(t.filters.values, option)
                    ? t.filters.values[option]
                    : option}
                </button>
              );
            })}
          </div>
        )}
        {"minutes" in condition && (
          <>
            <Input
              type="number"
              min={0}
              aria-label={t.filters.value(label)}
              value={String(condition.minutes)}
              onChange={(_, data) =>
                update({ minutes: Math.max(0, Math.round(Number(data.value))) })
              }
              style={{ width: "110px" }}
            />
            <span>{t.common.minutes}</span>
          </>
        )}
        {"value" in condition && typeof condition.value === "string" && (
          <Input
            className={mergeClasses(styles.value, isRegex && styles.mono)}
            type={field.kind === "time" ? "time" : "text"}
            aria-label={t.filters.value(label)}
            aria-invalid={bad}
            value={condition.value}
            onChange={(_, data) => update({ value: data.value })}
            maxLength={500}
          />
        )}
        {"value" in condition && typeof condition.value === "boolean" && (
          <Segmented
            label={label}
            value={condition.value ? "yes" : "no"}
            options={[
              { value: "yes", label: t.common.yes },
              { value: "no", label: t.common.no },
            ]}
            onChange={(value) => update({ value: value === "yes" })}
          />
        )}
      </div>
      {bad && (
        <span className={mergeClasses(styles.hint, styles.bad)}>
          {t.filters.badRegex}
        </span>
      )}
    </div>
  );
}
