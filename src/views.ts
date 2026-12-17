import { priorityRank } from "./sortTasks";
import type { Task } from "./types";

export type ViewId = "today" | "upcoming" | "inbox" | "anytime" | "all";

export interface ViewSection {
  id: "overdue" | "today" | "upcoming" | "inbox" | "anytime" | "waiting";
  label: string;
  tasks: Task[];
  /** Only missed deadlines are urgent. */
  urgent: boolean;
}

const LABELS: Record<ViewSection["id"], string> = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming",
  inbox: "Inbox",
  anytime: "Anytime",
  waiting: "Waiting",
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// The day a task is meant to be worked on: the plan if there is one, else the deadline.
const plannedAt = (t: Task): number | null => {
  const d = t.scheduled ?? t.due;
  return d ? d.getTime() : null;
};

function sectionOf(t: Task, todayStart: number, tomorrowStart: number): ViewSection["id"] {
  if (t.status === "waiting") return "waiting";
  if (t.due && startOfDay(t.due) < todayStart) return "overdue";
  const at = plannedAt(t);
  if (at === null) return t.anytime ? "anytime" : "inbox";
  return at < tomorrowStart ? "today" : "upcoming";
}

const ORDER: ViewSection["id"][] = ["overdue", "today", "upcoming", "inbox", "anytime", "waiting"];

const SHOWN: Record<ViewId, ViewSection["id"][]> = {
  today: ["overdue", "today"],
  upcoming: ["upcoming"],
  inbox: ["inbox"],
  anytime: ["anytime", "waiting"],
  all: ORDER,
};

const byPlan = (a: Task, b: Task) =>
  (plannedAt(a) ?? 0) - (plannedAt(b) ?? 0) || priorityRank(b.priority) - priorityRank(a.priority);

export function buildView(view: ViewId, tasks: Task[], now: Date): ViewSection[] {
  const todayStart = startOfDay(now);
  const tomorrowStart = todayStart + 86_400_000;
  const buckets = new Map<ViewSection["id"], Task[]>();
  for (const t of tasks) {
    if (t.completed) continue;
    const id = sectionOf(t, todayStart, tomorrowStart);
    buckets.set(id, [...(buckets.get(id) ?? []), t]);
  }
  return SHOWN[view]
    .filter((id) => buckets.has(id))
    .map((id) => ({
      id,
      label: LABELS[id],
      tasks: [...(buckets.get(id) as Task[])].sort(byPlan),
      urgent: id === "overdue",
    }));
}
