import { priorityRank } from "./priority";
import type { Task } from "./types";
import { sourceTrail } from "./sourceTrail";
import { buildView, type ViewId } from "./views";

export type GroupBy = "date" | "note" | "folder" | "tag" | "none";
export type SortBy = "plan" | "priority" | "note";
export interface Display {
  group: GroupBy;
  sort: SortBy;
}
export const DEFAULT_DISPLAY: Display = { group: "date", sort: "plan" };

// Inbox and Browse list undated tasks, so the date sections would be empty
// shells: they open grouped by where the tasks live instead.
export function defaultDisplay(view: ViewId | "history"): Display {
  return view === "inbox" || view === "browse" ? { group: "note", sort: "note" } : DEFAULT_DISPLAY;
}

export interface DisplayOptions {
  /** Path of the note the list is scoped to; its groups skip the note name. */
  hideNoteFor?: string;
}

export interface DisplaySection {
  key: string;
  label: string;
  tasks: Task[];
  urgent: boolean;
}

const planAt = (t: Task) => t.due?.getTime() ?? Infinity;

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

// One group per note + heading, in the order the sorted tasks first mention them.
function groupBySource(tasks: Task[], sort: SortBy, hideNoteFor?: string): DisplaySection[] {
  const groups = new Map<string, DisplaySection>();
  for (const t of sorted(tasks, sort)) {
    const key = `${t.filePath}\n${t.heading ?? ""}`;
    const label = sourceTrail(t, undefined, { hideNote: t.filePath === hideNoteFor }).join(" › ");
    const group = groups.get(key) ?? { key, label, tasks: [], urgent: false };
    group.tasks.push(t);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function buildDisplay(view: ViewId, tasks: Task[], display: Display, now: Date, opts: DisplayOptions = {}): DisplaySection[] {
  const sections = buildView(view, tasks, now);
  if (display.group === "date") {
    return sections.map((s) => ({ key: s.id, label: s.label, tasks: sorted(s.tasks, display.sort), urgent: s.urgent }));
  }
  const all = ([] as Task[]).concat(...sections.map((s) => s.tasks));
  if (display.group === "none") return all.length ? [{ key: "all", label: "", tasks: sorted(all, display.sort), urgent: false }] : [];
  if (display.group === "note") return groupBySource(all, display.sort, opts.hideNoteFor);
  if (display.group === "folder") return groupBy(all, (t) => (t.project ? [t.project] : []), "No folder", display.sort);
  return groupBy(all, (t) => t.tags, "No tag", display.sort);
}

// For a flat list: a subtask shown on its own is classified by its parent's plan
// unless it has one of its own. Returns copies; the originals stay untouched.
export function listWithInheritedPlan(tasks: Task[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const effective = (t: Task): Task => {
    const parent = t.parentId ? byId.get(t.parentId) : undefined;
    if (!parent || t.due || t.anytime) return t;
    const p = effective(parent);
    if (p.dueFromEvent) return t; // a meeting's date must not reach a subtask: recurrence would write it to the note
    return { ...t, due: p.due, hasTime: p.hasTime, anytime: p.anytime };
  };
  return tasks.map(effective);
}
