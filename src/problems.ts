const en = {
  signIn: "Sign in first.",
  notFound: "Not found.",
  badRequest: "The request is not valid.",
  wrongOrigin: "The request came from another website.",
  unexpected: "An unexpected error occurred.",
  googleLogin:
    "The Google login has expired or was revoked. Reconnect the account.",
  googleSignIn: "Google sign-in could not be reached.",
  googleBusy: "Google did not respond or is limiting requests.",
  googleAnswer: "Google sent an unexpected answer.",
  googleRefused: "Google refused access to the calendar.",
  googleCalendarGone: "The Google calendar no longer exists.",
  googleStatus: "Google answered with status {status}.",
  feedAddress: "The feed address is not a valid web address.",
  feedPrivate: "The feed address points to a private network.",
  feedOwn:
    "This app's own feeds cannot be added. Select their calendars instead.",
  feedExists: "This feed has already been added.",
  feedStatus: "The feed server answered with status {status}.",
  feedUnreachable: "The feed server could not be reached.",
  feedInterrupted: "The feed download was interrupted.",
  feedRedirects: "The feed redirects too many times.",
  feedSize: "The feed is larger than 20 MB.",
  feedSlow: "The feed took too long to read.",
  feedUnreadable: "The feed could not be read.",
  feedIncomplete: "The feed is not a complete iCalendar file.",
  feedRepeats: "The feed has an event that repeats too often.",
  feedTimeZone: "The feed uses an undefined time zone: {zone}",
  accountInUse: '"{name}" still uses this account.',
  copiesLeft:
    "This account still has {count} copied events that are being deleted.",
  rulesLeft:
    "Delete your rules first, so that their copied events are deleted too.",
  ruleCleaning: "This rule's copied events are being deleted.",
  calendarMissing: "A selected calendar no longer exists.",
  calendarReadOnly: "A destination calendar is read-only.",
  sameCalendar:
    "A calendar cannot be both source and destination of the same rule.",
  timeZone: "Unknown time zone: {zone}",
  badRegex: "Filter {filter} has an invalid regular expression: {pattern}",
  sharedFeed: "A calendar of this feed cannot be read.",
  interrupted: "Interrupted by a restart.",
  tooManyCopies: "This rule would create {count} copies. The limit is {limit}.",
  massDeletion:
    "This sync would delete {count} of {total} copies, so it was stopped.",
  rejectedEvents: "Events the destination did not accept: {count}",
  importInvalid: "The file is not a CALsync export, or it is damaged.",
  importConflict:
    "Parts of this export already belong to another user on this server.",
};

const de: Record<ProblemCode, string> = {
  signIn: "Bitte melde dich zuerst an.",
  notFound: "Nicht gefunden.",
  badRequest: "Die Anfrage ist ungültig.",
  wrongOrigin: "Die Anfrage kam von einer anderen Website.",
  unexpected: "Ein unerwarteter Fehler ist aufgetreten.",
  googleLogin:
    "Die Google-Anmeldung ist abgelaufen oder wurde widerrufen. Verbinde das Konto neu.",
  googleSignIn: "Die Google-Anmeldung ist nicht erreichbar.",
  googleBusy: "Google antwortet nicht oder begrenzt die Anfragen.",
  googleAnswer: "Google hat eine unerwartete Antwort gesendet.",
  googleRefused: "Google hat den Zugriff auf den Kalender verweigert.",
  googleCalendarGone: "Der Google-Kalender existiert nicht mehr.",
  googleStatus: "Google hat mit Status {status} geantwortet.",
  feedAddress: "Die Feed-Adresse ist keine gültige Webadresse.",
  feedPrivate: "Die Feed-Adresse verweist auf ein privates Netzwerk.",
  feedOwn:
    "Feeds dieser App können nicht hinzugefügt werden. Wähle stattdessen ihre Kalender aus.",
  feedExists: "Dieser Feed wurde bereits hinzugefügt.",
  feedStatus: "Der Feed-Server hat mit Status {status} geantwortet.",
  feedUnreachable: "Der Feed-Server ist nicht erreichbar.",
  feedInterrupted: "Der Download des Feeds wurde unterbrochen.",
  feedRedirects: "Der Feed leitet zu oft weiter.",
  feedSize: "Der Feed ist größer als 20 MB.",
  feedSlow: "Das Lesen des Feeds hat zu lange gedauert.",
  feedUnreadable: "Der Feed konnte nicht gelesen werden.",
  feedIncomplete: "Der Feed ist keine vollständige iCalendar-Datei.",
  feedRepeats: "Der Feed enthält einen Termin, der sich zu oft wiederholt.",
  feedTimeZone: "Der Feed verwendet eine nicht definierte Zeitzone: {zone}",
  accountInUse: "„{name}“ verwendet dieses Konto noch.",
  copiesLeft: "In diesem Konto werden noch {count} kopierte Termine gelöscht.",
  rulesLeft:
    "Lösche zuerst deine Regeln, damit auch ihre kopierten Termine gelöscht werden.",
  ruleCleaning: "Die kopierten Termine dieser Regel werden gerade gelöscht.",
  calendarMissing: "Ein ausgewählter Kalender existiert nicht mehr.",
  calendarReadOnly: "Ein Zielkalender ist schreibgeschützt.",
  sameCalendar:
    "Ein Kalender kann nicht zugleich Quelle und Ziel derselben Regel sein.",
  timeZone: "Unbekannte Zeitzone: {zone}",
  badRegex:
    "Filter {filter} enthält einen ungültigen regulären Ausdruck: {pattern}",
  sharedFeed: "Ein Kalender dieses Feeds kann nicht gelesen werden.",
  interrupted: "Durch einen Neustart unterbrochen.",
  tooManyCopies:
    "Diese Regel würde {count} Kopien erstellen. Das Limit ist {limit}.",
  massDeletion:
    "Diese Synchronisierung würde {count} von {total} Kopien löschen und wurde daher gestoppt.",
  rejectedEvents: "Vom Ziel nicht angenommene Termine: {count}",
  importInvalid: "Die Datei ist kein CALsync-Export oder ist beschädigt.",
  importConflict:
    "Teile dieses Exports gehören bereits einem anderen Benutzer auf diesem Server.",
};

export type ProblemCode = keyof typeof en;
export type Language = "en" | "de";

export interface Problem {
  code: ProblemCode;
  params: Record<string, string | number>;
}

export function describe(
  { code, params }: Problem,
  language: Language,
): string {
  const text = (language === "de" ? de : en)[code];
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ""));
}

/** The message is for people who call the API directly. */
export const problemBody = (
  code: ProblemCode,
  params: Problem["params"] = {},
) => ({
  code,
  params,
  message: describe({ code, params }, "en"),
});
