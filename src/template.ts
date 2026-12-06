// Shared by the server, which names copies, and the interface, which shows an example.
export const PLACEHOLDERS = ["event_name", "calendar_name", "email"] as const;
type Placeholder = (typeof PLACEHOLDERS)[number];

const pattern = new RegExp(`\\{(${PLACEHOLDERS.join("|")})\\}`, "g");

/** Replaces each placeholder, such as {event_name}, and leaves other braces as they are. */
export const fillTemplate = (
  template: string,
  values: Record<Placeholder, string>,
) => template.replace(pattern, (_, name: Placeholder) => values[name]);
