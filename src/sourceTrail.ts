import type { Task } from "./types";

// Where a task lives: note, nearest heading, and (for a subtask shown on its own) its parent.
// `hideNote` drops the note name, for lists that are already inside that note.
export function sourceTrail(task: Pick<Task, "fileName" | "heading">, parentText?: string, opts: { hideNote?: boolean } = {}): string[] {
  const trail = opts.hideNote ? [] : [task.fileName];
  if (task.heading && task.heading !== task.fileName) trail.push(task.heading);
  if (parentText) trail.push(parentText);
  return trail;
}
