import type { Task } from "./types";

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function dueMatches(task: Task, value: string, now: Date): boolean {
  if (value === "none") return task.due === null;
  if (!task.due) return false;
  const diff = Math.round((startOfDay(task.due) - startOfDay(now)) / 86_400_000);
  if (value === "today") return diff === 0;
  if (value === "tomorrow") return diff === 1;
  if (value === "overdue") return diff < 0;
  return false;
}

type Operator = (task: Task, value: string, now: Date) => boolean;

const OPERATORS: Record<string, Operator> = {
  tag: (t, v) => t.tags.some((tag) => tag.toLowerCase() === v.replace(/^#/, "")),
  note: (t, v) => t.filePath.toLowerCase().includes(v),
  due: (t, v, now) => dueMatches(t, v, now),
  status: (t, v) => t.status === v,
  priority: (t, v) => t.priority === v,
};

// Terms are space separated and ANDed; "quoted phrases" stay together;
// `op:value` uses an operator when the op is known, otherwise it is plain text.
export function matchesQuery(task: Task, query: string, now: Date = new Date()): boolean {
  const terms = (query.toLowerCase().match(/"[^"]*"|\S+/g) ?? []).map((t) => t.replace(/^"|"$/g, ""));
  const haystack = [task.text, task.fileName, task.heading ?? "", ...task.tags].join("\n").toLowerCase();
  return terms.every((term) => {
    const sep = term.indexOf(":");
    const op = sep > 0 ? OPERATORS[term.slice(0, sep)] : undefined;
    return op ? op(task, term.slice(sep + 1), now) : haystack.includes(term);
  });
}
