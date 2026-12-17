import type { Task } from "./types";

// Where a task lives: note, nearest heading, and (for a subtask shown on its own) its parent.
export function sourceTrail(task: Pick<Task, "fileName" | "heading">, parentText?: string): string[] {
  const trail = [task.fileName];
  if (task.heading && task.heading !== task.fileName) trail.push(task.heading);
  if (parentText) trail.push(parentText);
  return trail;
}
