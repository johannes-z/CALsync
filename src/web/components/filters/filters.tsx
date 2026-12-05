import { Button, makeStyles } from "@fluentui/react-components";
import { AddRegular } from "@fluentui/react-icons";
import type { PreviewEvent } from "../../lib/api.ts";
import { useText } from "../../hooks/context.ts";
import { Segmented, SectionTitle } from "../ui.tsx";
import { useUiStyles } from "../ui-styles.ts";
import { FilterList } from "./filter-list.tsx";
import { FilterPanel } from "./filter-panel.tsx";
import {
  type FeedConfig,
  type Filter,
  filterCounts,
} from "../../utils/rule-config.ts";

type Selection = Pick<FeedConfig, "filters" | "otherwise">;

const useStyles = makeStyles({
  rest: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px 12px",
    padding: "0 2px",
  },
  label: { flex: 1, whiteSpace: "nowrap" },
});

/** The filters of a rule or feed, and what happens to everything else. */
export function FiltersSection({
  value,
  preview,
  onChange,
  onEdit,
}: {
  value: Selection;
  preview: PreviewEvent[] | null;
  onChange: (value: Selection) => void;
  onEdit: (index: number) => void;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  return (
    <>
      <SectionTitle>{t.rules.filters}</SectionTitle>
      <p className={ui.hint}>{t.rules.filtersHint}</p>
      <FilterList
        filters={value.filters}
        counts={filterCounts(preview ?? [], value.filters.length)}
        onEdit={onEdit}
        onChange={(filters) => onChange({ ...value, filters })}
      />
      <div className={styles.rest}>
        <span className={styles.label}>{t.rules.everythingElse}</span>
        <Segmented
          label={t.rules.everythingElse}
          value={value.otherwise}
          options={[
            { value: "include", label: t.rules.include },
            { value: "exclude", label: t.rules.exclude },
          ]}
          onChange={(otherwise) => onChange({ ...value, otherwise })}
        />
        <Button
          icon={<AddRegular />}
          onClick={() => {
            const empty: Filter = {
              action: "exclude",
              match: "any",
              conditions: [],
            };
            onChange({ ...value, filters: [...value.filters, empty] });
            onEdit(value.filters.length);
          }}
        >
          {t.rules.addFilter}
        </Button>
      </div>
    </>
  );
}

/** Edits one filter in place of the whole panel. A filter left without conditions goes away. */
export function EditFilter({
  value,
  index,
  preview,
  onChange,
  onClose,
}: {
  value: Selection;
  index: number;
  preview: PreviewEvent[] | null;
  onChange: (value: Selection) => void;
  onClose: () => void;
}) {
  const filter = value.filters[index];
  if (!filter) return null;
  const without = () => value.filters.filter((_, i) => i !== index);
  return (
    <FilterPanel
      filter={filter}
      index={index}
      count={filterCounts(preview ?? [], value.filters.length)[index] ?? 0}
      onChange={(changed) =>
        onChange({
          ...value,
          filters: value.filters.map((f, i) => (i === index ? changed : f)),
        })
      }
      onDelete={() => {
        onChange({ ...value, filters: without() });
        onClose();
      }}
      onDone={() => {
        if (filter.conditions.length === 0)
          onChange({ ...value, filters: without() });
        onClose();
      }}
    />
  );
}
