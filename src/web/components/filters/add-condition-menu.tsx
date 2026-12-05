import {
  Button,
  Menu,
  MenuGroup,
  MenuGroupHeader,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from "@fluentui/react-components";
import { AddRegular } from "@fluentui/react-icons";
import type { Texts } from "../../lib/i18n.ts";
import { useText } from "../../hooks/context.ts";
import {
  type Condition,
  CONDITION_FIELDS,
  defaultCondition,
  type Field,
} from "../../utils/rule-config.ts";

const GROUPS: (keyof Texts["filters"]["groups"])[] = [
  "text",
  "people",
  "time",
  "status",
];

/** All fields, grouped by topic. */
export function AddConditionMenu({
  onAdd,
}: {
  onAdd: (condition: Condition) => void;
}) {
  const t = useText();
  const fields = Object.keys(CONDITION_FIELDS) as Field[];
  return (
    // Shrinks to the space there is, with a scroll bar, rather than leaving the window.
    <Menu positioning={{ autoSize: true }}>
      <MenuTrigger disableButtonEnhancement>
        <Button icon={<AddRegular />}>{t.filters.addCondition}</Button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {GROUPS.map((group) => (
            <MenuGroup key={group}>
              <MenuGroupHeader>{t.filters.groups[group]}</MenuGroupHeader>
              {fields
                .filter((field) => CONDITION_FIELDS[field].group === group)
                .map((field) => (
                  <MenuItem
                    key={field}
                    onClick={() => onAdd(defaultCondition(field))}
                  >
                    {t.filters.fields[field]}
                  </MenuItem>
                ))}
            </MenuGroup>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
