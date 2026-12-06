import { hasText } from "../../../lib/i18n.ts";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { useText } from "../../../hooks/context.ts";
import { ErrorBar } from "../../../components/ui.tsx";

const useStyles = makeStyles({
  page: {
    minHeight: "100vh",
    boxSizing: "border-box",
    padding: tokens.spacingHorizontalXXL,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
  },
  main: {
    width: "100%",
    maxWidth: "360px",
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  title: {
    margin: `0 0 ${tokens.spacingVerticalS}`,
    fontSize: tokens.fontSizeBase600,
    lineHeight: tokens.lineHeightBase600,
    fontWeight: tokens.fontWeightSemibold,
    textAlign: "center",
  },
  button: { minHeight: "44px" },
});

export function SignIn({
  providers,
  error,
}: {
  providers: { id: string; label: string }[];
  /** Why the last sign-in failed, as the server reports it in the address. */
  error?: string;
}) {
  const styles = useStyles();
  const t = useText();
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1 className={styles.title}>{t.common.app}</h1>
        <ErrorBar>
          {error &&
            (hasText(t.signIn.errors, error)
              ? t.signIn.errors[error]
              : t.signIn.errors["login-failed"])}
        </ErrorBar>
        {providers.length === 0 && <p>{t.signIn.noProviders}</p>}
        {providers.map((provider, index) => (
          <Button
            key={provider.id}
            as="a"
            href={`/auth/login/${provider.id}`}
            appearance={index === 0 ? "primary" : "outline"}
            className={styles.button}
          >
            {t.signIn.with(provider.label)}
          </Button>
        ))}
      </main>
    </div>
  );
}
