import type { Priority } from "./priority";
import type { TaskStatus } from "./status";

export interface RepeatRule {
  count: number;
  unit: "day" | "week" | "month" | "year";
}

export interface Task {
  /** Stable identity: `${filePath}::${line}` */
  id: string;
  /** Task text with [due:: ...] syntax stripped */
  text: string;
  due: Date | null;
  /** true when [due:: 2025-01-15 14:30] — false when date-only */
  hasTime: boolean;
  /** done or cancelled */
  completed: boolean;
  /** From the checkbox character: [ ] open, [/] in progress, [?] waiting, [x] done, [-] cancelled */
  status: TaskStatus;
  /** [anytime::] — reviewed and intentionally undated */
  anytime: boolean;
  /** Set when [done:: YYYY-MM-DD HH:MM] annotation is present in task text */
  completedAt?: Date;
  /** vault-relative path e.g. "folder/note.md" */
  filePath: string;
  /** display name without extension e.g. "note" */
  fileName: string;
  /** 0-indexed line number in the file */
  line: number;
  /** Set when [repeat:: every ...] annotation is present in task text */
  repeat: RepeatRule | null;
  /** id of the nearest task ancestor in the list tree, or null if top-level */
  parentId: string | null;
  /** Set when [priority:: high|medium|low] annotation is present in task text */
  priority: Priority | null;
  /** #tags found in the task text (without the leading #) */
  tags: string[];
  /** Frontmatter `project:`, else the containing folder's name; null for root-level notes */
  project: string | null;
  /** Text of the nearest heading above the task, or null */
  heading: string | null;
  /** Event ids from the note's `event` / `events` properties */
  noteEvents?: string[];
  /** The linked meeting, added when tasks are read from the store (see events.ts) */
  meeting?: { title: string; start: Date; hasTime: boolean };
  /** true when `due` is borrowed from the meeting rather than written in the note */
  dueFromEvent?: boolean;
}
