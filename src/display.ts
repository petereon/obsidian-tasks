import { priorityRank } from "./sortTasks";
import type { Task } from "./types";
import { buildView, type ViewId } from "./views";

export type GroupBy = "date" | "note" | "folder" | "tag" | "none";
export type SortBy = "plan" | "priority" | "note";
export interface Display {
  group: GroupBy;
  sort: SortBy;
}
export const DEFAULT_DISPLAY: Display = { group: "date", sort: "plan" };

export interface DisplaySection {
  key: string;
  label: string;
  tasks: Task[];
  urgent: boolean;
}

const planAt = (t: Task) => (t.scheduled ?? t.due)?.getTime() ?? Infinity;

const SORTERS: Record<SortBy, ((a: Task, b: Task) => number) | null> = {
  plan: null, // buildView already orders by plan; keep it stable
  priority: (a, b) => priorityRank(b.priority) - priorityRank(a.priority) || planAt(a) - planAt(b),
  note: (a, b) => a.fileName.localeCompare(b.fileName) || a.line - b.line,
};

const planOrder = (a: Task, b: Task) => planAt(a) - planAt(b) || priorityRank(b.priority) - priorityRank(a.priority);

function sorted(tasks: Task[], sort: SortBy): Task[] {
  return [...tasks].sort(SORTERS[sort] ?? planOrder);
}

// `empty` labels sort after real groups.
function groupBy(tasks: Task[], keysOf: (t: Task) => string[], empty: string, sort: SortBy): DisplaySection[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const keys = keysOf(t);
    for (const k of keys.length ? keys : [empty]) groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.keys()]
    .sort((a, b) => (a === empty ? 1 : b === empty ? -1 : a.localeCompare(b)))
    .map((k) => ({ key: k, label: k, tasks: sorted(groups.get(k) as Task[], sort), urgent: false }));
}

export function buildDisplay(view: ViewId, tasks: Task[], display: Display, now: Date): DisplaySection[] {
  const sections = buildView(view, tasks, now);
  if (display.group === "date") {
    return sections.map((s) => ({ key: s.id, label: s.label, tasks: sorted(s.tasks, display.sort), urgent: s.urgent }));
  }
  const all = ([] as Task[]).concat(...sections.map((s) => s.tasks));
  if (display.group === "none") return all.length ? [{ key: "all", label: "", tasks: sorted(all, display.sort), urgent: false }] : [];
  if (display.group === "note") return groupBy(all, (t) => [t.fileName], "No note", display.sort);
  if (display.group === "folder") return groupBy(all, (t) => (t.project ? [t.project] : []), "No folder", display.sort);
  return groupBy(all, (t) => t.tags, "No tag", display.sort);
}

// For a flat list: a subtask shown on its own is classified by its parent's plan
// unless it has one of its own. Returns copies; the originals stay untouched.
export function listWithInheritedPlan(tasks: Task[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const effective = (t: Task): Task => {
    const parent = t.parentId ? byId.get(t.parentId) : undefined;
    if (!parent || t.due || t.scheduled || t.anytime) return t;
    const p = effective(parent);
    return { ...t, due: p.due, hasTime: p.hasTime, scheduled: p.scheduled, anytime: p.anytime };
  };
  return tasks.map(effective);
}
