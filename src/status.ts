export type TaskStatus = "open" | "in-progress" | "waiting" | "done" | "cancelled";

const CHAR_TO_STATUS: Record<string, TaskStatus> = {
  " ": "open",
  "/": "in-progress",
  "?": "waiting",
  x: "done",
  X: "done",
  "-": "cancelled",
};

export const STATUS_CHAR: Record<TaskStatus, string> = {
  open: " ",
  "in-progress": "/",
  waiting: "?",
  done: "x",
  cancelled: "-",
};

// Unknown custom checkbox characters (e.g. "!") count as done, matching the old behaviour.
export function statusFromChar(char: string): TaskStatus {
  return CHAR_TO_STATUS[char] ?? "done";
}

export function isClosed(status: TaskStatus): boolean {
  return status === "done" || status === "cancelled";
}
