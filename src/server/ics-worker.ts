import type { Problem } from "../problems.ts";
import { SyncError } from "./event.ts";
import { parseFeed } from "./ics.ts";

declare const self: Worker;

self.onmessage = ({ data }: MessageEvent<Parameters<typeof parseFeed>>) => {
  try {
    self.postMessage({ events: parseFeed(...data) });
  } catch (error) {
    const unknown: Problem = { code: "feedUnreadable", params: {} };
    const problem = error instanceof SyncError ? error.problem : unknown;
    self.postMessage({ problem });
  }
};
