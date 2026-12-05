/**
 * Gives Fluent's controls the look of the UI plan's "Button states" and "Input states" boards.
 * Runs after Fluent's own styles. Selectors repeat Fluent's, so that these replace them.
 * Colors are the variables in plan.css.
 */
import {
  type ButtonState,
  type CheckboxState,
  type DropdownState,
  type FluentProviderCustomStyleHooks,
  type InputState,
  makeStyles,
  type MenuItemState,
  type MenuPopoverState,
  mergeClasses,
  type OptionState,
  type SelectState,
  type SwitchState,
  tokens,
} from "@fluentui/react-components";
import { createElement } from "react";

const v = (name: string) => `var(--cs-${name})`;
const borders = (color: string) => ({
  borderTopColor: color,
  borderRightColor: color,
  borderBottomColor: color,
  borderLeftColor: color,
});
const ICON = " .fui-Button__icon";

const useButton = makeStyles({
  base: {
    minHeight: "44px",
    minWidth: "auto",
    padding: "8px 14px",
    borderRadius: tokens.borderRadiusXLarge,
    gap: "8px",
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 600,
    textDecorationLine: "none",
  },
  secondary: {
    backgroundColor: "transparent",
    color: v("fg"),
    ...borders(v("border")),
    ":hover": {
      backgroundColor: v("hover"),
      color: v("fg"),
      ...borders(v("border-hover")),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("pressed"),
      color: v("fg"),
      ...borders(v("border-pressed")),
    },
  },
  primary: { ...borders("transparent") },
  icon: {
    width: "44px",
    height: "44px",
    minWidth: "44px",
    maxWidth: "44px",
    padding: 0,
    backgroundColor: "transparent",
    color: v("fg-muted"),
    ...borders("transparent"),
    [`&${ICON}`]: { color: "inherit" },
    ":hover": {
      backgroundColor: v("hover"),
      color: v("fg"),
      ...borders("transparent"),
    },
    [`:hover${ICON}`]: { color: "inherit" },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("pressed"),
      color: v("fg"),
      ...borders("transparent"),
    },
    [`:hover:active${ICON},:active:focus-visible${ICON}`]: { color: "inherit" },
  },
  danger: {
    backgroundColor: v("danger"),
    color: v("on-danger"),
    ...borders("transparent"),
    ":hover": { backgroundColor: v("danger-hover"), color: v("on-danger") },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("danger-pressed"),
      color: v("on-danger"),
    },
  },
  dangerIcon: {
    color: v("danger-fg"),
    ":hover": {
      backgroundColor: v("danger-bg-hover"),
      color: v("danger-fg-hover"),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("danger-bg-pressed"),
      color: v("danger-fg-hover"),
    },
  },
  warningIcon: {
    color: v("warning-fg"),
    ":hover": {
      backgroundColor: v("warning-bg-hover"),
      color: v("warning-fg-hover"),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("warning-bg-pressed"),
      color: v("warning-fg-hover"),
    },
  },
  // Listed again for hover and press, which the other styles set.
  disabledFilled: {
    backgroundColor: v("bg-disabled"),
    color: v("fg-disabled"),
    ...borders("transparent"),
    ":hover": {
      backgroundColor: v("bg-disabled"),
      color: v("fg-disabled"),
      ...borders("transparent"),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: v("bg-disabled"),
      color: v("fg-disabled"),
      ...borders("transparent"),
    },
  },
  disabledOutline: {
    backgroundColor: "transparent",
    color: v("fg-disabled"),
    ...borders(v("border-disabled")),
    ":hover": {
      backgroundColor: "transparent",
      color: v("fg-disabled"),
      ...borders(v("border-disabled")),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: "transparent",
      color: v("fg-disabled"),
      ...borders(v("border-disabled")),
    },
  },
  disabledIcon: {
    color: v("fg-disabled"),
    ":hover": { backgroundColor: "transparent", color: v("fg-disabled") },
    ":hover:active,:active:focus-visible": {
      backgroundColor: "transparent",
      color: v("fg-disabled"),
    },
  },
});

/** A button's tone, set with `data-tone` on the button: "danger" or "warning". */
function useButtonPlan(state: unknown) {
  const s = state as ButtonState;
  const styles = useButton();
  const tone = (s.root as { "data-tone"?: string })["data-tone"];
  const disabled = s.disabled || s.disabledFocusable;
  const filled = s.appearance === "primary" || tone === "danger";
  s.root.className = mergeClasses(
    s.root.className,
    styles.base,
    s.iconOnly
      ? styles.icon
      : s.appearance === "primary"
        ? styles.primary
        : tone !== "danger" && styles.secondary,
    !s.iconOnly && tone === "danger" && styles.danger,
    s.iconOnly && tone === "danger" && styles.dangerIcon,
    s.iconOnly && tone === "warning" && styles.warningIcon,
    disabled &&
      (s.iconOnly
        ? styles.disabledIcon
        : filled
          ? styles.disabledFilled
          : styles.disabledOutline),
  );
}

const field = {
  minHeight: "40px",
  borderRadius: tokens.borderRadiusXLarge,
  backgroundColor: v("input"),
  color: v("fg"),
  ...borders(v("border")),
  ":hover": borders(v("border-hover")),
  // Focus shows Fluent's brand line at the bottom, as the plan does, and keeps the border.
  ":active,:focus-within": borders(v("border")),
  ":focus-within": borders(v("border")),
  ":active": borders(v("border")),
};
const disabledField = {
  backgroundColor: "transparent",
  color: v("fg-disabled"),
  ...borders(v("border-disabled")),
  ":hover": borders(v("border-disabled")),
};

const useFields = makeStyles({
  field,
  invalid: {
    ...borders(v("invalid")),
    ":hover": borders(v("invalid")),
    ":active,:focus-within": borders(v("invalid")),
    ":focus-within": borders(v("invalid")),
  },
  disabled: disabledField,
  // The text's column may shrink below the text, which then ends in an ellipsis.
  dropdownButton: {
    minHeight: "38px",
    minWidth: 0,
    gridTemplateColumns: "[content] minmax(0, 1fr) [icon] auto [end]",
  },
  dropdownValue: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  select: { ...field, height: "40px" },
  selectDisabled: disabledField,
});

function useInputPlan(state: unknown) {
  const s = state as InputState;
  const styles = useFields();
  const disabled = !!s.input.disabled;
  const invalid =
    s.input["aria-invalid"] === true || s.input["aria-invalid"] === "true";
  s.root.className = mergeClasses(
    s.root.className,
    disabled ? styles.disabled : styles.field,
    !disabled && invalid && styles.invalid,
  );
}

function useDropdownPlan(state: unknown) {
  const s = state as DropdownState;
  const styles = useFields();
  s.root.className = mergeClasses(
    s.root.className,
    s.disabled ? styles.disabled : styles.field,
  );
  s.button.className = mergeClasses(s.button.className, styles.dropdownButton);
  // The chosen text is a bare text node in the button's grid, which cannot end in an ellipsis.
  s.button.children = createElement(
    "span",
    { className: styles.dropdownValue },
    s.button.children,
  );
}

function useSelectPlan(state: unknown) {
  const s = state as SelectState;
  const styles = useFields();
  s.select.className = mergeClasses(
    s.select.className,
    s.select.disabled ? styles.selectDisabled : styles.select,
  );
}

const useLists = makeStyles({
  list: {
    padding: "4px",
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: v("menu"),
    border: `1px solid ${v("menu-border")}`,
    boxShadow: "0 8px 16px rgba(0, 0, 0, 0.35)",
  },
  item: {
    minHeight: "36px",
    padding: "0 8px",
    borderRadius: tokens.borderRadiusLarge,
    color: v("fg"),
    backgroundColor: "transparent",
    ":hover": { backgroundColor: v("option-hover"), color: v("fg") },
    ":active": { backgroundColor: v("option-hover"), color: v("fg") },
    ":hover:active": { backgroundColor: v("option-hover"), color: v("fg") },
  },
});

function useListboxPlan(state: unknown) {
  const s = state as { root: { className?: string } };
  s.root.className = mergeClasses(s.root.className, useLists().list);
}
function useOptionPlan(state: unknown) {
  const s = state as OptionState;
  s.root.className = mergeClasses(s.root.className, useLists().item);
}
function useMenuPopoverPlan(state: unknown) {
  const s = state as MenuPopoverState;
  s.root.className = mergeClasses(s.root.className, useLists().list);
}
function useMenuItemPlan(state: unknown) {
  const s = state as MenuItemState;
  s.root.className = mergeClasses(s.root.className, useLists().item);
}

const INDICATOR = " ~ .fui-Switch__indicator";
const OFF = ':enabled:not(:checked):not([aria-disabled="true"])';
const ON = ':enabled:checked:not([aria-disabled="true"])';
const track = (background: string) => ({
  backgroundColor: background,
  color: v("thumb"),
  ...borders("transparent"),
});

const useSwitch = makeStyles({
  // A 16px knob, centred, 3px from each end with Fluent's 1px border.
  indicator: {
    width: "40px",
    height: "22px",
    display: "flex",
    alignItems: "center",
    padding: "0 2px",
    fontSize: "16px",
  },
  input: {
    // 40px less the knob and 3px at each end.
    [`:checked${INDICATOR} > *`]: { transform: "translateX(18px)" },
    [`${OFF}${INDICATOR}`]: track(v("switch")),
    [`${OFF}:hover${INDICATOR}`]: track(v("switch-hover")),
    [`${OFF}:hover:active${INDICATOR}`]: track(v("switch-pressed")),
    [`${ON}${INDICATOR}`]: track("var(--colorCompoundBrandBackground)"),
    [`${ON}:hover${INDICATOR}`]: track(
      "var(--colorCompoundBrandBackgroundHover)",
    ),
    [`${ON}:hover:active${INDICATOR}`]: track(
      "var(--colorCompoundBrandBackgroundPressed)",
    ),
  },
});

function useSwitchPlan(state: unknown) {
  const s = state as SwitchState;
  const styles = useSwitch();
  s.indicator.className = mergeClasses(s.indicator.className, styles.indicator);
  s.input.className = mergeClasses(s.input.className, styles.input);
}

const useCheckbox = makeStyles({
  indicator: {
    width: "20px",
    height: "20px",
    borderRadius: tokens.borderRadiusMedium,
    fontSize: "14px",
  },
  label: { color: v("fg") },
});

function useCheckboxPlan(state: unknown) {
  const s = state as CheckboxState;
  const styles = useCheckbox();
  if (s.indicator)
    s.indicator.className = mergeClasses(
      s.indicator.className,
      styles.indicator,
    );
  if (s.label)
    s.label.className = mergeClasses(s.label.className, styles.label);
}

export const styleHooks: FluentProviderCustomStyleHooks = {
  useButtonStyles_unstable: useButtonPlan,
  useInputStyles_unstable: useInputPlan,
  useDropdownStyles_unstable: useDropdownPlan,
  useSelectStyles_unstable: useSelectPlan,
  useListboxStyles_unstable: useListboxPlan,
  useOptionStyles_unstable: useOptionPlan,
  useMenuPopoverStyles_unstable: useMenuPopoverPlan,
  useMenuItemStyles_unstable: useMenuItemPlan,
  useSwitchStyles_unstable: useSwitchPlan,
  useCheckboxStyles_unstable: useCheckboxPlan,
};
