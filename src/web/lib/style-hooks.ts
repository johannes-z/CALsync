// Selectors repeat Fluent's, so that these styles, which run after Fluent's, replace them.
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
    padding: `${tokens.spacingVerticalS} 14px`,
    borderRadius: tokens.borderRadiusMedium,
    gap: tokens.spacingHorizontalS,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: "none",
  },
  secondary: {
    backgroundColor: tokens.colorTransparentBackground,
    color: tokens.colorNeutralForeground1,
    ...borders(tokens.colorNeutralStroke1),
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
      ...borders(tokens.colorNeutralStroke1Hover),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
      color: tokens.colorNeutralForeground1,
      ...borders(tokens.colorNeutralStroke1Pressed),
    },
  },
  primary: { ...borders(tokens.colorTransparentStroke) },
  icon: {
    width: "44px",
    height: "44px",
    minWidth: "44px",
    maxWidth: "44px",
    padding: 0,
    backgroundColor: tokens.colorTransparentBackground,
    color: tokens.colorNeutralForeground3,
    ...borders(tokens.colorTransparentStroke),
    [`&${ICON}`]: { color: "inherit" },
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
      ...borders(tokens.colorTransparentStroke),
    },
    [`:hover${ICON}`]: { color: "inherit" },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
      color: tokens.colorNeutralForeground1,
      ...borders(tokens.colorTransparentStroke),
    },
    [`:hover:active${ICON},:active:focus-visible${ICON}`]: { color: "inherit" },
  },
  danger: {
    backgroundColor: tokens.colorStatusDangerBackground3,
    color: tokens.colorNeutralForegroundStaticInverted,
    ...borders(tokens.colorTransparentStroke),
    ":hover": {
      backgroundColor: tokens.colorStatusDangerBackground3Hover,
      color: tokens.colorNeutralForegroundStaticInverted,
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorStatusDangerBackground3Pressed,
      color: tokens.colorNeutralForegroundStaticInverted,
    },
  },
  dangerIcon: {
    color: tokens.colorStatusDangerForeground1,
    ":hover": {
      backgroundColor: tokens.colorStatusDangerBackground1,
      color: tokens.colorStatusDangerForeground1,
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorStatusDangerBackground2,
      color: tokens.colorStatusDangerForeground1,
    },
  },
  warningIcon: {
    color: tokens.colorStatusWarningForeground1,
    ":hover": {
      backgroundColor: tokens.colorStatusWarningBackground1,
      color: tokens.colorStatusWarningForeground1,
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorStatusWarningBackground2,
      color: tokens.colorStatusWarningForeground1,
    },
  },
  // Listed again for hover and press, which the other styles set.
  disabledFilled: {
    backgroundColor: tokens.colorNeutralBackgroundDisabled,
    color: tokens.colorNeutralForegroundDisabled,
    ...borders(tokens.colorTransparentStroke),
    ":hover": {
      backgroundColor: tokens.colorNeutralBackgroundDisabled,
      color: tokens.colorNeutralForegroundDisabled,
      ...borders(tokens.colorTransparentStroke),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorNeutralBackgroundDisabled,
      color: tokens.colorNeutralForegroundDisabled,
      ...borders(tokens.colorTransparentStroke),
    },
  },
  disabledOutline: {
    backgroundColor: tokens.colorTransparentBackground,
    color: tokens.colorNeutralForegroundDisabled,
    ...borders(tokens.colorNeutralStrokeDisabled),
    ":hover": {
      backgroundColor: tokens.colorTransparentBackground,
      color: tokens.colorNeutralForegroundDisabled,
      ...borders(tokens.colorNeutralStrokeDisabled),
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorTransparentBackground,
      color: tokens.colorNeutralForegroundDisabled,
      ...borders(tokens.colorNeutralStrokeDisabled),
    },
  },
  disabledIcon: {
    color: tokens.colorNeutralForegroundDisabled,
    ":hover": {
      backgroundColor: tokens.colorTransparentBackground,
      color: tokens.colorNeutralForegroundDisabled,
    },
    ":hover:active,:active:focus-visible": {
      backgroundColor: tokens.colorTransparentBackground,
      color: tokens.colorNeutralForegroundDisabled,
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
  borderRadius: tokens.borderRadiusMedium,
  backgroundColor: tokens.colorNeutralBackground1,
  color: tokens.colorNeutralForeground1,
  ...borders(tokens.colorNeutralStroke1),
  ":hover": borders(tokens.colorNeutralStroke1Hover),
  // Focus shows Fluent's brand line at the bottom, and keeps the border.
  ":active,:focus-within": borders(tokens.colorNeutralStroke1),
  ":focus-within": borders(tokens.colorNeutralStroke1),
  ":active": borders(tokens.colorNeutralStroke1),
};
const disabledField = {
  backgroundColor: "transparent",
  color: tokens.colorNeutralForegroundDisabled,
  ...borders(tokens.colorNeutralStrokeDisabled),
  ":hover": borders(tokens.colorNeutralStrokeDisabled),
};

const useFields = makeStyles({
  field,
  invalid: {
    ...borders(tokens.colorPaletteRedBorder2),
    ":hover": borders(tokens.colorPaletteRedBorder2),
    ":active,:focus-within": borders(tokens.colorPaletteRedBorder2),
    ":focus-within": borders(tokens.colorPaletteRedBorder2),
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
    padding: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorTransparentStroke}`,
    boxShadow: tokens.shadow16,
  },
  item: {
    minHeight: "36px",
    padding: `0 ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorTransparentBackground,
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
    },
    ":active": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
    },
    ":hover:active": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
    },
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
  color: tokens.colorNeutralForegroundInverted,
  ...borders("transparent"),
});

const useSwitch = makeStyles({
  // A 16px knob, centred, 3px from each end with Fluent's 1px border.
  indicator: {
    width: "40px",
    height: "22px",
    display: "flex",
    alignItems: "center",
    padding: `0 ${tokens.spacingHorizontalXXS}`,
    fontSize: tokens.fontSizeBase400,
  },
  input: {
    // 40px less the knob and 3px at each end.
    [`:checked${INDICATOR} > *`]: { transform: "translateX(18px)" },
    [`${OFF}${INDICATOR}`]: track(tokens.colorNeutralStrokeAccessible),
    [`${OFF}:hover${INDICATOR}`]: track(
      tokens.colorNeutralStrokeAccessibleHover,
    ),
    [`${OFF}:hover:active${INDICATOR}`]: track(
      tokens.colorNeutralStrokeAccessiblePressed,
    ),
    [`${ON}${INDICATOR}`]: track(tokens.colorCompoundBrandBackground),
    [`${ON}:hover${INDICATOR}`]: track(
      tokens.colorCompoundBrandBackgroundHover,
    ),
    [`${ON}:hover:active${INDICATOR}`]: track(
      tokens.colorCompoundBrandBackgroundPressed,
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
    fontSize: tokens.fontSizeBase300,
  },
  label: { color: tokens.colorNeutralForeground1 },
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
