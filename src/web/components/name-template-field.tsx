import { Field, Input, makeStyles, tokens } from "@fluentui/react-components";
import { useRef } from "react";
import { useText } from "../hooks/context.ts";
import type { PreviewEvent } from "../lib/api.ts";
import { fillTemplate, PLACEHOLDERS } from "../../template.ts";

const BRACED = PLACEHOLDERS.map((name) => `{${name}}`);

const useStyles = makeStyles({
  hint: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalSNudge,
    color: tokens.colorNeutralForeground3,
  },
  placeholder: {
    minHeight: "28px",
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: tokens.strokeWidthThick,
    },
  },
  example: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    overflowWrap: "anywhere",
  },
  from: { color: tokens.colorNeutralForeground3 },
  to: { fontWeight: tokens.fontWeightSemibold },
});

export function NameTemplateField({
  value,
  onChange,
  example,
}: {
  value: string;
  onChange: (value: string) => void;
  example?: Pick<PreviewEvent, "title" | "calendar" | "email">;
}) {
  const styles = useStyles();
  const t = useText();
  const input = useRef<HTMLInputElement>(null);
  // Where the cursor was before a placeholder button took the focus.
  const cursor = useRef<[number, number] | null>(null);
  const remember = () => {
    const element = input.current;
    if (element)
      cursor.current = [
        element.selectionStart ?? value.length,
        element.selectionEnd ?? value.length,
      ];
  };

  function insert(placeholder: string) {
    const [start, end] = cursor.current ?? [value.length, value.length];
    onChange(value.slice(0, start) + placeholder + value.slice(end));
    const after = start + placeholder.length;
    cursor.current = [after, after];
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(after, after);
    });
  }

  return (
    <>
      <Field label={t.rules.eventName}>
        <Input
          ref={input}
          value={value}
          maxLength={200}
          onChange={(_, data) => onChange(data.value)}
          onSelect={remember}
          onKeyUp={remember}
          onClick={remember}
        />
      </Field>
      <div className={styles.hint}>
        {t.rules.placeholdersHint}
        {BRACED.map((placeholder, index) => (
          <span key={placeholder}>
            {index === BRACED.length - 1 && `${t.common.and} `}
            <button
              type="button"
              className={styles.placeholder}
              onClick={() => insert(placeholder)}
            >
              {placeholder}
            </button>
            {index < BRACED.length - 2 && ","}
          </span>
        ))}
      </div>
      {example ? (
        <div className={styles.example}>
          <span className={styles.from}>{example.title}</span>
          <span aria-label={t.rules.becomes}>→</span>
          <span className={styles.to}>
            {fillTemplate(value, {
              event_name: example.title,
              calendar_name: example.calendar,
              email: example.email,
            })}
          </span>
        </div>
      ) : (
        <div className={`${styles.example} ${styles.from}`}>
          {t.rules.noExample}
        </div>
      )}
    </>
  );
}
