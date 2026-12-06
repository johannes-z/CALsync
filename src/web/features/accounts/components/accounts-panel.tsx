import {
  Button,
  ColorSwatch,
  makeStyles,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  SwatchPicker,
  tokens,
} from "@fluentui/react-components";
import { GOOGLE_COLORS } from "../../../utils/colors.ts";
import {
  ArrowClockwiseRegular,
  ArrowSyncRegular,
  DeleteRegular,
  LinkRegular,
} from "@fluentui/react-icons";
import { useState } from "react";
import type { Account } from "../../../lib/api.ts";
import { useDescribe, useText } from "../../../hooks/context.ts";
import {
  Confirm,
  ErrorBar,
  PanelHeader,
  RowText,
  SectionTitle,
} from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";
import { FeedForm } from "./feed-form.tsx";

const useStyles = makeStyles({
  head: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalSNudge} ${tokens.spacingHorizontalSNudge} ${tokens.spacingVerticalSNudge} 14px`,
  },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  problem: { color: tokens.colorPaletteRedForeground1 },
  // Six to a line, as Google's own picker.
  swatches: { flexWrap: "wrap", maxWidth: "216px" },
  dot: {
    width: "12px",
    height: "12px",
    borderRadius: tokens.borderRadiusMedium,
    flex: "none",
  },
  pick: {
    width: "28px",
    height: "28px",
    margin: "-8px 0 -8px -8px",
    padding: tokens.spacingHorizontalS,
    boxSizing: "content-box",
    border: 0,
    background: "none",
    cursor: "pointer",
    ":focus-visible": {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
      borderRadius: tokens.borderRadiusMedium,
    },
  },
  pickDot: {
    display: "block",
    width: "12px",
    height: "12px",
    borderRadius: tokens.borderRadiusMedium,
    margin: tokens.spacingHorizontalS,
    outline: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  calendar: {
    display: "flex",
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalSNudge} 14px`,
    alignItems: "center",
  },
});

function ColorPicker({
  name,
  color,
  onColor,
}: {
  name: string;
  color: string | null;
  onColor: (color: string) => void;
}) {
  const styles = useStyles();
  const t = useText();
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(_, data) => setOpen(data.open)}
      withArrow
    >
      <PopoverTrigger disableButtonEnhancement>
        <button
          type="button"
          className={styles.pick}
          aria-label={t.accounts.colorOf(name)}
          title={t.accounts.colorOf(name)}
        >
          <span
            className={styles.pickDot}
            style={{ background: color ?? "transparent" }}
          />
        </button>
      </PopoverTrigger>
      <PopoverSurface>
        <SwatchPicker
          aria-label={t.accounts.colorOf(name)}
          layout="row"
          shape="circular"
          className={styles.swatches}
          selectedValue={color ?? ""}
          onSelectionChange={(_, data) => {
            setOpen(false);
            onColor(data.selectedValue);
          }}
        >
          {GOOGLE_COLORS.map((value, index) => (
            <ColorSwatch
              key={value}
              value={value}
              color={value}
              aria-label={t.rules.googleColors[index]}
              title={t.rules.googleColors[index]}
            />
          ))}
        </SwatchPicker>
      </PopoverSurface>
    </Popover>
  );
}

export function AccountsPanel({
  accounts,
  onRemove,
  onRefresh,
  onColor,
  onAddFeed,
}: {
  accounts: Account[];
  onRemove: (id: string) => Promise<void>;
  /** Reads the account's calendars again, after calendars were added or removed there. */
  onRefresh: (id: string) => Promise<void>;
  /** Chooses the color of a feed's calendar, which has none of its own. */
  onColor: (calendarId: string, color: string) => Promise<void>;
  onAddFeed: (name: string, url: string) => Promise<void>;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const describe = useDescribe();
  const [removing, setRemoving] = useState<Account | null>(null);
  const [error, setError] = useState("");

  const [refreshing, setRefreshing] = useState<string | null>(null);
  async function refresh(account: Account) {
    setRefreshing(account.id);
    setError("");
    try {
      await onRefresh(account.id);
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setRefreshing(null);
    }
  }

  async function remove(account: Account) {
    setRemoving(null);
    setError("");
    try {
      await onRemove(account.id);
    } catch (failure) {
      setError(describe(failure));
    }
  }

  return (
    <div className={ui.panel}>
      <PanelHeader title={t.accounts.title} />
      <ErrorBar>{error}</ErrorBar>
      {accounts.length === 0 && <p className={ui.hint}>{t.accounts.none}</p>}
      {accounts.map((account) => {
        const expired = account.problem?.code === "googleLogin";
        return (
          <section
            key={account.id}
            aria-label={account.name}
            className={ui.card}
          >
            <div className={styles.head}>
              <RowText
                title={<strong>{account.name}</strong>}
                secondary={
                  account.problem ? (
                    <span className={styles.problem}>
                      {expired
                        ? t.accounts.loginExpired
                        : describe(account.problem)}
                    </span>
                  ) : (
                    <span className={styles.ok}>{t.accounts.connected}</span>
                  )
                }
              />
              {expired && (
                <Button
                  as="a"
                  href="/auth/google"
                  appearance="subtle"
                  icon={<ArrowSyncRegular />}
                  data-tone="warning"
                  aria-label={t.accounts.reconnect(account.name)}
                  title={t.accounts.reconnect(account.name)}
                />
              )}
              <Button
                appearance="subtle"
                icon={<ArrowClockwiseRegular />}
                aria-label={t.accounts.refresh(account.name)}
                title={t.accounts.refresh(account.name)}
                disabled={refreshing === account.id}
                onClick={() => refresh(account)}
              />
              <Button
                appearance="subtle"
                icon={<DeleteRegular />}
                data-tone="danger"
                aria-label={t.accounts.remove(account.name)}
                title={t.common.remove}
                onClick={() => setRemoving(account)}
              />
            </div>
            {account.calendars.map((calendar) => (
              <div key={calendar.id} className={styles.calendar}>
                {account.provider === "ics" ? (
                  <ColorPicker
                    name={calendar.name}
                    color={calendar.color}
                    onColor={async (color) => {
                      setError("");
                      try {
                        await onColor(calendar.id, color);
                      } catch (failure) {
                        setError(describe(failure));
                      }
                    }}
                  />
                ) : (
                  // Google's color, changed in Google Calendar.
                  <span
                    aria-hidden
                    className={styles.dot}
                    style={{ background: calendar.color ?? undefined }}
                  />
                )}
                <span className={ui.grow}>{calendar.name}</span>
                <span className={ui.side}>
                  {calendar.writable ? t.common.readWrite : t.common.readOnly}
                </span>
              </div>
            ))}
          </section>
        );
      })}
      <SectionTitle>{t.common.add}</SectionTitle>
      <Button
        as="a"
        href="/auth/google"
        appearance="primary"
        icon={<LinkRegular />}
      >
        {t.accounts.connectGoogle}
      </Button>
      <FeedForm onAdd={onAddFeed} />
      <Confirm
        open={removing !== null}
        title={t.accounts.removeQuestion(removing?.name ?? "")}
        confirm={t.common.remove}
        danger
        onConfirm={() => removing && remove(removing)}
        onCancel={() => setRemoving(null)}
      >
        {t.accounts.removeExplain}
      </Confirm>
    </div>
  );
}
