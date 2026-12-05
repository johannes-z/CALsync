import { Field, Input, makeStyles, tokens } from "@fluentui/react-components";
import { useRef } from "react";
import { useText } from "../hooks/context.ts";
import { fillTemplate } from "../utils/rule-config.ts";

const PLACEHOLDERS = ["{event_name}", "{calendar_name}"];

const useStyles = makeStyles({
  hint: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px",
    color: tokens.colorNeutralForeground3,
  },
  placeholder: {
    minHeight: "28px",
    padding: "2px 8px",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusLarge,
    background: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: "ui-monospace, Consolas, monospace",
    fontSize: "12px",
    cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":focus-visible": {
      outline: `2px solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: "2px",
    },
  },
  example: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    padding: "8px 12px",
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: tokens.colorNeutralBackground3,
    overflowWrap: "anywhere",
  },
  from: { color: tokens.colorNeutralForeground3 },
  to: { fontWeight: tokens.fontWeightSemibold },
});

/** An event name with placeholders, and how it turns out for one event. */
export function NameTemplateField({
  value,
  onChange,
  example,
}: {
  value: string;
  onChange: (value: string) => void;
  example?: { title: string; calendar: string };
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
        {PLACEHOLDERS.map((placeholder, index) => (
          <span key={placeholder}>
            {index > 0 && `${t.common.and} `}
            <button
              type="button"
              className={styles.placeholder}
              onClick={() => insert(placeholder)}
            >
              {placeholder}
            </button>
          </span>
        ))}
      </div>
      {example ? (
        <div className={styles.example}>
          <span className={styles.from}>{example.title}</span>
          <span aria-label={t.rules.becomes}>→</span>
          <span className={styles.to}>
            {fillTemplate(value, example.title, example.calendar)}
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
