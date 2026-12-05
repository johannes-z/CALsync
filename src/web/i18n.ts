/** Every text of the interface. Problem texts come from problems.ts. */
import type { Language } from "../problems.ts";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

const en = {
  /** Words used in many places. */
  common: {
    app: "Calendar Sync",
    calendars: "Calendars",
    back: "Back",
    cancel: "Cancel",
    close: "Close",
    readWrite: "Read and write",
    readOnly: "Read only",
    remove: "Remove",
    add: "Add",
    name: "Name",
    minutes: "minutes",
    events: (n: number) => plural(n, "event", "events"),
    copies: (n: number) => plural(n, "copy", "copies"),
    and: "and",
    or: "or",
    done: "Done",
    yes: "Yes",
    no: "No",
  },
  /** The side panel's start. */
  home: {
    upToDate: "Up to date",
    needsAttention: "Needs attention",
    rules: "Rules",
    feeds: "iCal feeds",
    addOrManage: "Add or manage",
    newRule: "New rule",
    newFeed: "New iCal feed",
    syncHistory: "Sync history",
    signOut: "Sign out",
    showCalendar: (name: string) => `Show ${name}`,
  },
  /** The week and month views. */
  calendar: {
    week: "Week",
    month: "Month",
    today: "Today",
    previous: "Previous",
    next: "Next",
    now: "Now",
    allDay: "All day",
    more: (n: number) => `${n} more`,
    timeRange: (from: string, to: string) => `${from} to ${to}`,
    preview: (copied: number, total: number) =>
      `Preview: ${copied} of ${plural(total, "event is copied", "events are copied")}`,
    feedSummary: (n: number) => `${plural(n, "event", "events")} in this feed`,
    notCopiedFilter: (n: number) => `Not copied: filter ${n}`,
    notCopiedRest: "Not copied: everything else",
    unreadable: (name: string, problem: string) =>
      `${name} could not be read. ${problem}`,
    copiedBy: (rule: string) => `${rule} copies it`,
    leftOutBy: (rule: string, filter: number) =>
      `${rule} leaves it out with filter ${filter}`,
    leftOutRest: (rule: string) =>
      `${rule} leaves it out with "Everything else"`,
    noRuleUses: "No rule copies events from this calendar.",
    calendarOf: (calendar: string) => `Calendar: ${calendar}`,
  },
  /** Calendars and accounts. */
  accounts: {
    title: "Calendars and accounts",
    connected: "Connected",
    loginExpired: "Login expired",
    remove: (name: string) => `Remove ${name}`,
    refresh: (name: string) => `Refresh ${name}`,
    colorOf: (name: string) => `Color of ${name}`,
    reconnect: (name: string) => `Reconnect ${name}`,
    removeQuestion: (name: string) => `Remove ${name}?`,
    removeExplain:
      "Its calendars disappear from this app. Nothing is deleted at Google or at the feed.",
    connectGoogle: "Connect a Google account",
    addIcsFeed: "Add an ICS feed",
    feedAddress: "Feed address",
    storedEncrypted: "The address is stored encrypted.",
    addFeed: "Add feed",
    none: "No accounts yet. Connect a Google account or add a feed to start.",
  },
  /** Rules and their panel. */
  rules: {
    name: "Rule name",
    nameHint: "Optional. Without one, the rule is called by its calendars.",
    copyFrom: "Copy from",
    copyTo: "Copy to",
    chooseCalendars: "Choose calendars",
    syncEvery: "Sync every",
    daysAhead: "Days ahead",
    active: "Sync automatically",
    filters: "Filters",
    filtersHint: "Checked from top to bottom. The first match decides.",
    everythingElse: "Everything else",
    include: "Include",
    exclude: "Exclude",
    addFilter: "Add filter",
    duplicateFilter: (n: number) => `Duplicate filter ${n}`,
    moveFilterUp: (n: number) => `Move filter ${n} up`,
    noConditions: "No conditions yet",
    eventName: "Event name",
    placeholdersHint: "You can use",
    becomes: "becomes",
    noExample: "No event to preview",
    details: "Details",
    showCopiesAs: "Show copies as",
    likeOriginal: "Like original",
    showAsHintSame: "Free events stay free, all others are busy.",
    showAsHintAll: (value: string) =>
      `All copies are shown as ${value.toLowerCase()}.`,
    color: "Color",
    calendarDefault: "Calendar default",
    googleColors: [
      "Lavender",
      "Sage",
      "Grape",
      "Flamingo",
      "Banana",
      "Tangerine",
      "Peacock",
      "Graphite",
      "Blueberry",
      "Basil",
      "Tomato",
    ],
    copyDescription: "Copy description",
    copyLocation: "Copy location",
    markPrivate: "Mark as private",
    reminders: "Reminders",
    save: "Save rule",
    syncNow: "Sync now",
    synced: (summary: string) => `Synced. ${summary}.`,
    copiedEvents: "Copied events",
    eventsIn: (n: number, calendars: string) =>
      `${plural(n, "event", "events")} in ${calendars}`,
    deleteCopies: "Delete copies",
    delete: "Delete rule",
    askDeleteCopies: (n: number) =>
      `Delete the ${plural(n, "copied event", "copied events")} and pause this rule?`,
    askDelete: (n: number) =>
      `Delete this rule and its ${plural(n, "copied event", "copied events")}?`,
    confirmDelete: "Delete rule and copies",
    originalsUntouched:
      "Your original events are not touched. This continues in the background if you leave.",
    deleting:
      "Deleting copied events… This continues in the background if you leave.",
    status: {
      paused: "Paused",
      blocked: "Needs your OK",
      failed: "Failed",
      running: "Syncing",
      deletingCopies: "Deleting copies",
      deletingRule: "Deleting",
    },
  },
  /** Filters and their conditions. */
  filters: {
    title: (n: number) => `Filter ${n}`,
    backToRule: "Back to the rule",
    matchingEvents: "What to do with matching events",
    matchesIf: "An event matches if it meets",
    anyCondition: "Any condition",
    allConditions: "All conditions",
    addCondition: "Add condition",
    decidedBy: (n: number) =>
      `${plural(n, "event", "events")} decided by this filter`,
    delete: "Delete filter",
    comparison: (field: string) => `${field} comparison`,
    value: (field: string) => `${field} value`,
    removeCondition: (field: string) => `Remove ${field}`,
    badRegex: "This is not a valid regex yet",
    nothingYet: "nothing yet",
    groups: { text: "Text", people: "People", time: "Time", status: "Status" },
    fields: {
      title: "Title",
      description: "Description",
      location: "Location",
      category: "Category",
      organizer: "Organizer",
      attendee: "Attendee",
      weekday: "Weekday",
      startTime: "Start time",
      endTime: "End time",
      duration: "Duration",
      showAs: "Shown as",
      response: "Your response",
      visibility: "Visibility",
      allDay: "All-day",
      recurring: "Repeating",
    },
    ops: {
      contains: "contains",
      notContains: "does not contain",
      equals: "is",
      notEquals: "is not",
      startsWith: "starts with",
      endsWith: "ends with",
      regex: "matches regex",
      notRegex: "does not match regex",
      in: "is any of",
      notIn: "is none of",
      before: "before",
      after: "after",
      longerThan: "longer than",
      shorterThan: "shorter than",
    },
    values: {
      Mon: "Mon",
      Tue: "Tue",
      Wed: "Wed",
      Thu: "Thu",
      Fri: "Fri",
      Sat: "Sat",
      Sun: "Sun",
      free: "Free",
      tentative: "Tentative",
      busy: "Busy",
      away: "Away",
      accepted: "Accepted",
      declined: "Declined",
      none: "No answer",
      public: "Public",
      private: "Private",
    } as Record<string, string>,
  },
  /** iCal feeds published by the app. */
  feeds: {
    name: "Feed name",
    link: "Link",
    copyLink: "Copy link",
    copied: "Copied",
    newLink: "Create new link",
    linkHint:
      "Anyone with this link can read the feed. A new link locks out everyone who has the old one.",
    linkAfterSave: "The link is created when you save the feed.",
    newLinkQuestion: "Create a new link?",
    newLinkExplain:
      "Everyone who has the old link loses access. Calendar apps must subscribe to the new link.",
    includeDescription: "Include description",
    includeLocation: "Include location",
    save: "Save feed",
    delete: "Delete feed",
    deleteQuestion: "Delete this feed?",
    deleteExplain:
      "Calendar apps that subscribed to its link stop receiving events.",
  },
  /** Sync history. */
  history: {
    pausedForOk: (rule: string) => `${rule} is paused for your OK.`,
    wouldDelete: (count: number, total: number) =>
      `The last sync would have deleted ${count} of ${total} copies. Nothing was changed.`,
    deleteNCopies: (n: number) => `Delete ${plural(n, "copy", "copies")}`,
    checkRule: "Check the rule",
    created: (n: number) => `${n} created`,
    updated: (n: number) => `${n} updated`,
    deleted: (n: number) => `${n} deleted`,
    noChanges: "No changes",
    none: "No syncs yet.",
    deletedRule: "Deleted rule",
    justNow: "Just now",
    minutesAgo: (n: number) => plural(n, "minute ago", "minutes ago"),
    hoursAgo: (n: number) => plural(n, "hour ago", "hours ago"),
    daysAgo: (n: number) => plural(n, "day ago", "days ago"),
  },
  /** The sign-in page. */
  signIn: {
    with: (provider: string) => `Sign in with ${provider}`,
    noProviders:
      "No sign-in is set up yet. The administrator sets AUTH_PROVIDERS and its settings, as .env.example describes.",
    errors: {
      "login-expired": "The sign-in took too long. Try again.",
      "login-failed": "The sign-in did not work. Try again.",
      "login-cookie":
        "Your browser did not keep the sign-in going. Open the app at its configured address and try again.",
      "provider-unreachable":
        "The sign-in provider could not be reached. Try again later, or ask the administrator to check its address.",
      "not-allowed":
        "This account may not use this app. Ask its administrator to add your email.",
      "missing-permission":
        "Google did not grant access to the calendars. Allow all requested permissions.",
    } as Record<string, string>,
  },
  /** Settings. */
  settings: {
    title: "Settings",
    hint: "Saved with your account, for all your devices.",
    weekStart: "First day of the week",
    weekdays: { 0: "Sunday", 1: "Monday", 6: "Saturday" } as Record<
      number,
      string
    >,
    theme: "Theme",
    themes: { system: "System", light: "Light", dark: "Dark" },
    language: "Language",
  },
};

export type Texts = typeof en;

const pluralDe = plural;

const de: Texts = {
  /** Words used in many places. */
  common: {
    app: "Calendar Sync",
    calendars: "Kalender",
    back: "Zurück",
    cancel: "Abbrechen",
    close: "Schließen",
    readWrite: "Lesen und schreiben",
    readOnly: "Nur lesen",
    remove: "Entfernen",
    add: "Hinzufügen",
    name: "Name",
    minutes: "Minuten",
    events: (n) => pluralDe(n, "Termin", "Termine"),
    copies: (n) => pluralDe(n, "Kopie", "Kopien"),
    and: "und",
    or: "oder",
    done: "Fertig",
    yes: "Ja",
    no: "Nein",
  },
  /** The side panel's start. */
  home: {
    upToDate: "Aktuell",
    needsAttention: "Braucht Aufmerksamkeit",
    rules: "Regeln",
    feeds: "iCal-Feeds",
    addOrManage: "Hinzufügen oder verwalten",
    newRule: "Neue Regel",
    newFeed: "Neuer iCal-Feed",
    syncHistory: "Synchronisierungsverlauf",
    signOut: "Abmelden",
    showCalendar: (name) => `${name} anzeigen`,
  },
  /** The week and month views. */
  calendar: {
    week: "Woche",
    month: "Monat",
    today: "Heute",
    previous: "Zurück",
    next: "Weiter",
    now: "Jetzt",
    allDay: "Ganztägig",
    more: (n) => `${n} weitere`,
    timeRange: (from, to) => `${from} bis ${to}`,
    preview: (copied, total) =>
      `Vorschau: ${copied} von ${pluralDe(total, "Termin wird", "Terminen werden")} kopiert`,
    feedSummary: (n) => `${pluralDe(n, "Termin", "Termine")} in diesem Feed`,
    notCopiedFilter: (n) => `Nicht kopiert: Filter ${n}`,
    notCopiedRest: "Nicht kopiert: alle anderen",
    unreadable: (name, problem) =>
      `${name} konnte nicht gelesen werden. ${problem}`,
    copiedBy: (rule) => `${rule} kopiert ihn`,
    leftOutBy: (rule, filter) => `${rule} lässt ihn mit Filter ${filter} aus`,
    leftOutRest: (rule) => `${rule} lässt ihn mit „Alle anderen“ aus`,
    noRuleUses: "Keine Regel kopiert Termine aus diesem Kalender.",
    calendarOf: (calendar) => `Kalender: ${calendar}`,
  },
  /** Calendars and accounts. */
  accounts: {
    title: "Kalender und Konten",
    connected: "Verbunden",
    loginExpired: "Anmeldung abgelaufen",
    remove: (name) => `${name} entfernen`,
    refresh: (name) => `${name} aktualisieren`,
    colorOf: (name) => `Farbe von ${name}`,
    reconnect: (name) => `${name} neu verbinden`,
    removeQuestion: (name) => `${name} entfernen?`,
    removeExplain:
      "Seine Kalender verschwinden aus dieser App. Bei Google oder im Feed wird nichts gelöscht.",
    connectGoogle: "Google-Konto verbinden",
    addIcsFeed: "ICS-Feed hinzufügen",
    feedAddress: "Feed-Adresse",
    storedEncrypted: "Die Adresse wird verschlüsselt gespeichert.",
    addFeed: "Feed hinzufügen",
    none: "Noch keine Konten. Verbinde ein Google-Konto oder füge einen Feed hinzu.",
  },
  /** Rules and their panel. */
  rules: {
    name: "Name der Regel",
    nameHint:
      "Optional. Ohne Namen wird die Regel nach ihren Kalendern benannt.",
    copyFrom: "Kopieren aus",
    copyTo: "Kopieren nach",
    chooseCalendars: "Kalender wählen",
    syncEvery: "Synchronisieren alle",
    daysAhead: "Tage voraus",
    active: "Automatisch synchronisieren",
    filters: "Filter",
    filtersHint: "Von oben nach unten geprüft. Der erste Treffer entscheidet.",
    everythingElse: "Alle anderen",
    include: "Kopieren",
    exclude: "Auslassen",
    addFilter: "Filter hinzufügen",
    duplicateFilter: (n) => `Filter ${n} duplizieren`,
    moveFilterUp: (n) => `Filter ${n} nach oben`,
    noConditions: "Noch keine Bedingungen",
    eventName: "Terminname",
    placeholdersHint: "Du kannst verwenden:",
    becomes: "wird zu",
    noExample: "Kein Termin für die Vorschau",
    details: "Details",
    showCopiesAs: "Kopien anzeigen als",
    likeOriginal: "Wie Original",
    showAsHintSame:
      "Freie Termine bleiben frei, alle anderen sind beschäftigt.",
    showAsHintAll: (value) => `Alle Kopien werden als „${value}“ angezeigt.`,
    color: "Farbe",
    calendarDefault: "Kalenderfarbe",
    googleColors: [
      "Lavendel",
      "Salbei",
      "Weintraube",
      "Flamingo",
      "Banane",
      "Mandarine",
      "Pfau",
      "Graphit",
      "Heidelbeere",
      "Basilikum",
      "Tomate",
    ],
    copyDescription: "Beschreibung kopieren",
    copyLocation: "Ort kopieren",
    markPrivate: "Als privat markieren",
    reminders: "Erinnerungen",
    save: "Regel speichern",
    syncNow: "Jetzt synchronisieren",
    synced: (summary) => `Synchronisiert. ${summary}.`,
    copiedEvents: "Kopierte Termine",
    eventsIn: (n, calendars) =>
      `${pluralDe(n, "Termin", "Termine")} in ${calendars}`,
    deleteCopies: "Kopien löschen",
    delete: "Regel löschen",
    askDeleteCopies: (n) =>
      `${pluralDe(n, "kopierten Termin", "kopierte Termine")} löschen und diese Regel pausieren?`,
    askDelete: (n) =>
      `Diese Regel und ${pluralDe(n, "kopierten Termin", "kopierte Termine")} löschen?`,
    confirmDelete: "Regel und Kopien löschen",
    originalsUntouched:
      "Deine Originaltermine bleiben unverändert. Das läuft im Hintergrund weiter, wenn du die Seite verlässt.",
    deleting:
      "Kopierte Termine werden gelöscht… Das läuft im Hintergrund weiter, wenn du die Seite verlässt.",
    status: {
      paused: "Pausiert",
      blocked: "Wartet auf dein OK",
      failed: "Fehlgeschlagen",
      running: "Synchronisiert",
      deletingCopies: "Löscht Kopien",
      deletingRule: "Wird gelöscht",
    },
  },
  /** Filters and their conditions. */
  filters: {
    title: (n) => `Filter ${n}`,
    backToRule: "Zurück zur Regel",
    matchingEvents: "Was mit passenden Terminen geschieht",
    matchesIf: "Ein Termin passt, wenn er erfüllt:",
    anyCondition: "Eine Bedingung",
    allConditions: "Alle Bedingungen",
    addCondition: "Bedingung hinzufügen",
    decidedBy: (n) =>
      `${pluralDe(n, "Termin", "Termine")} von diesem Filter entschieden`,
    delete: "Filter löschen",
    comparison: (field) => `${field}: Vergleich`,
    value: (field) => `${field}: Wert`,
    removeCondition: (field) => `${field} entfernen`,
    badRegex: "Das ist noch kein gültiger regulärer Ausdruck",
    nothingYet: "noch nichts",
    groups: {
      text: "Text",
      people: "Personen",
      time: "Zeit",
      status: "Status",
    },
    fields: {
      title: "Titel",
      description: "Beschreibung",
      location: "Ort",
      category: "Kategorie",
      organizer: "Organisator",
      attendee: "Teilnehmer",
      weekday: "Wochentag",
      startTime: "Beginn",
      endTime: "Ende",
      duration: "Dauer",
      showAs: "Anzeigen als",
      response: "Deine Antwort",
      visibility: "Sichtbarkeit",
      allDay: "Ganztägig",
      recurring: "Wiederholt",
    },
    ops: {
      contains: "enthält",
      notContains: "enthält nicht",
      equals: "ist",
      notEquals: "ist nicht",
      startsWith: "beginnt mit",
      endsWith: "endet mit",
      regex: "passt zu regulärem Ausdruck",
      notRegex: "passt nicht zu regulärem Ausdruck",
      in: "ist eines von",
      notIn: "ist keines von",
      before: "vor",
      after: "nach",
      longerThan: "länger als",
      shorterThan: "kürzer als",
    },
    values: {
      Mon: "Mo",
      Tue: "Di",
      Wed: "Mi",
      Thu: "Do",
      Fri: "Fr",
      Sat: "Sa",
      Sun: "So",
      free: "Frei",
      tentative: "Vorläufig",
      busy: "Beschäftigt",
      away: "Abwesend",
      accepted: "Zugesagt",
      declined: "Abgesagt",
      none: "Keine Antwort",
      public: "Öffentlich",
      private: "Privat",
    },
  },
  /** iCal feeds published by the app. */
  feeds: {
    name: "Name des Feeds",
    link: "Link",
    copyLink: "Link kopieren",
    copied: "Kopiert",
    newLink: "Neuen Link erstellen",
    linkHint:
      "Jeder mit diesem Link kann den Feed lesen. Ein neuer Link sperrt alle aus, die den alten haben.",
    linkAfterSave: "Der Link wird beim Speichern erstellt.",
    newLinkQuestion: "Neuen Link erstellen?",
    newLinkExplain:
      "Alle, die den alten Link haben, verlieren den Zugriff. Kalender-Apps müssen den neuen Link abonnieren.",
    includeDescription: "Beschreibung übernehmen",
    includeLocation: "Ort übernehmen",
    save: "Feed speichern",
    delete: "Feed löschen",
    deleteQuestion: "Diesen Feed löschen?",
    deleteExplain:
      "Kalender-Apps, die seinen Link abonniert haben, erhalten keine Termine mehr.",
  },
  /** Sync history. */
  history: {
    pausedForOk: (rule) => `${rule} wartet auf dein OK.`,
    wouldDelete: (count, total) =>
      `Die letzte Synchronisierung hätte ${count} von ${total} Kopien gelöscht. Nichts wurde geändert.`,
    deleteNCopies: (n) => `${pluralDe(n, "Kopie", "Kopien")} löschen`,
    checkRule: "Regel prüfen",
    created: (n) => `${n} erstellt`,
    updated: (n) => `${n} geändert`,
    deleted: (n) => `${n} gelöscht`,
    noChanges: "Keine Änderungen",
    none: "Noch keine Synchronisierungen.",
    deletedRule: "Gelöschte Regel",
    justNow: "Gerade eben",
    minutesAgo: (n) => `vor ${pluralDe(n, "Minute", "Minuten")}`,
    hoursAgo: (n) => `vor ${pluralDe(n, "Stunde", "Stunden")}`,
    daysAgo: (n) => `vor ${pluralDe(n, "Tag", "Tagen")}`,
  },
  /** The sign-in page. */
  signIn: {
    with: (provider) => `Mit ${provider} anmelden`,
    noProviders:
      "Es ist noch keine Anmeldung eingerichtet. Die Administration setzt AUTH_PROVIDERS und die zugehörigen Einstellungen, wie in .env.example beschrieben.",
    errors: {
      "login-expired":
        "Die Anmeldung hat zu lange gedauert. Versuche es noch einmal.",
      "login-failed":
        "Die Anmeldung hat nicht funktioniert. Versuche es noch einmal.",
      "login-cookie":
        "Dein Browser hat die Anmeldung nicht fortgesetzt. Öffne die App unter ihrer eingerichteten Adresse und versuche es noch einmal.",
      "provider-unreachable":
        "Der Anmeldedienst ist nicht erreichbar. Versuche es später noch einmal, oder bitte die Administration, seine Adresse zu prüfen.",
      "not-allowed":
        "Dieses Konto darf diese App nicht verwenden. Bitte die Person, die sie betreibt, deine E-Mail-Adresse hinzuzufügen.",
      "missing-permission":
        "Google hat keinen Zugriff auf die Kalender gewährt. Erlaube alle angefragten Berechtigungen.",
    },
  },
  /** Settings. */
  settings: {
    title: "Einstellungen",
    hint: "Mit deinem Konto gespeichert, für alle deine Geräte.",
    weekStart: "Erster Tag der Woche",
    weekdays: { 0: "Sonntag", 1: "Montag", 6: "Samstag" },
    theme: "Design",
    themes: { system: "System", light: "Hell", dark: "Dunkel" },
    language: "Sprache",
  },
};

export const texts: Record<Language, Texts> = { en, de };

/** The first of the browser's languages that the app knows. */
export function browserLanguage(languages: readonly string[]): Language {
  for (const tag of languages) {
    const base = tag.toLowerCase().split("-")[0];
    if (base === "de" || base === "en") return base;
  }
  return "en";
}
