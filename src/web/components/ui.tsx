/** Small building blocks the panels share, following the UI plan. */
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  MessageBar,
  MessageBarBody,
  mergeClasses,
} from "@fluentui/react-components";
import { ChevronLeftRegular, ChevronRightRegular } from "@fluentui/react-icons";
import { createLink, Link } from "@tanstack/react-router";
import { forwardRef, type ReactNode } from "react";
import { useText } from "../hooks/context.ts";
import { useUiStyles } from "./ui-styles.ts";

export function PanelHeader({
  title,
  back = "/",
  onBack,
  backLabel,
  children,
}: {
  title: string;
  back?: string;
  /** For panels inside a panel, such as a filter inside its rule. */
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
}) {
  const styles = useUiStyles();
  const t = useText();
  return (
    <div className={styles.header}>
      {onBack ? (
        <button
          type="button"
          className={styles.back}
          aria-label={backLabel ?? t.common.back}
          onClick={onBack}
        >
          <ChevronLeftRegular />
        </button>
      ) : (
        <Link
          to={back}
          className={styles.back}
          aria-label={backLabel ?? t.common.back}
        >
          <ChevronLeftRegular />
        </Link>
      )}
      <h1 className={styles.h1} title={title}>
        {title}
      </h1>
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className={useUiStyles().h2}>{children}</h2>;
}

/** A row that opens another panel. */
const RowAnchor = forwardRef<
  HTMLAnchorElement,
  React.AnchorHTMLAttributes<HTMLAnchorElement>
>(({ className, children, ...props }, ref) => {
  const styles = useUiStyles();
  return (
    <a ref={ref} className={mergeClasses(styles.row, className)} {...props}>
      {children}
      <ChevronRightRegular aria-hidden className={styles.side} />
    </a>
  );
});
export const RowLink = createLink(RowAnchor);

export function RowText({
  title,
  secondary,
}: {
  title: ReactNode;
  secondary?: ReactNode;
}) {
  const styles = useUiStyles();
  return (
    <span className={styles.grow}>
      <span className={styles.block}>{title}</span>
      {secondary && <span className={styles.secondary}>{secondary}</span>}
    </span>
  );
}

/** One choice of a few, such as Include or Exclude. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const styles = useUiStyles();
  return (
    <div role="radiogroup" aria-label={label} className={styles.segmented}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={mergeClasses(
            styles.segment,
            option.value === value && styles.segmentOn,
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ErrorBar({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <MessageBar intent="error">
      <MessageBarBody>{children}</MessageBarBody>
    </MessageBar>
  );
}

/** Asks before something that cannot be undone. */
export function Confirm({
  open,
  title,
  children,
  confirm,
  onConfirm,
  onCancel,
  danger,
}: {
  /** For deleting: the plan's red confirm button. */
  danger?: boolean;
  open: boolean;
  title: string;
  children: ReactNode;
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useText();
  return (
    <Dialog open={open} onOpenChange={(_, data) => !data.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent>{children}</DialogContent>
          <DialogActions>
            <Button
              appearance={danger ? undefined : "primary"}
              data-tone={danger ? "danger" : undefined}
              onClick={onConfirm}
            >
              {confirm}
            </Button>
            <Button onClick={onCancel}>{t.common.cancel}</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
