import type { Problem } from "../problems.ts";
import { SyncError } from "./event.ts";
import { parseFeed, type ParseReply } from "./ics.ts";

declare const self: Worker;

const reply = (message: ParseReply) => self.postMessage(message);

self.onmessage = ({ data }: MessageEvent<Parameters<typeof parseFeed>>) => {
  try {
    reply({ events: parseFeed(...data) });
  } catch (error) {
    const unknown: Problem = { code: "feedUnreadable", params: {} };
    reply({ problem: error instanceof SyncError ? error.problem : unknown });
  }
};
