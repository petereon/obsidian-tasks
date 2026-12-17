import type { Task } from "./types";
import { buildView } from "./views";

// Same set as the Today view: missed deadlines plus everything planned for today.
export function countAttentionTasks(tasks: Task[], now: Date): number {
  return buildView("today", tasks, now).reduce((n, s) => n + s.tasks.length, 0);
}
