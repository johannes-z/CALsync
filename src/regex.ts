import { RE2JS } from "re2js";

/** RE2 runs in linear time, so a user's pattern cannot block the server. The interface checks patterns with it too. */
export const compileRegex = (pattern: string) =>
  RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE);
