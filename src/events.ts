import type { Task } from "./types";

/*
 * Meeting links, read from plain files only: the events YAML (written by a calendar tool) and `[event:: evt-…]`
 * fields or `event`/`events` note properties. No other plugin is called.
 */

export interface EventInfo {
  title: string;
  start: Date | null;
  hasTime: boolean;
  /** false for cancelled, vanished or declined meetings: they label a task but give it no deadline */
  plannable: boolean;
}

export type EventIndex = Map<string, EventInfo>;

const ID = /^evt-[a-z2-7]{8}$/;
// a code span or a stray backtick run (both kept as written), or an event field with the space before it.
// A span closes on a run of the same length; no lookbehind, which older iOS cannot parse.
const CODE_OR_EVENT = /((`+)(?!`).*?[^`]\2(?!`)|`+)|\s*\[event::\s*(evt-[a-z2-7]{8})\s*\]/g;

// YAML parsers hand over dates either as strings or as Date objects (all-day ones at UTC midnight).
function startOf(start: any): { start: Date | null; hasTime: boolean } {
  const { dateTime, date } = start ?? {};
  let d: Date | null = null;
  if (dateTime) d = new Date(dateTime);
  else if (date instanceof Date) d = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  else if (typeof date === "string") d = new Date(`${date}T00:00`);
  return { start: d && !Number.isNaN(d.getTime()) ? d : null, hasTime: !!dateTime };
}

/** `doc` is the parsed events file: `{ events: [{ id, ids, summary, start, attendees, remote }] }`. */
export function indexEvents(doc: unknown): EventIndex {
  const index: EventIndex = new Map();
  const events = (doc as { events?: unknown } | null | undefined)?.events;
  if (!Array.isArray(events)) return index;
  for (const e of events) {
    if (typeof e?.id !== "string") continue;
    const state = e.remote?.state;
    const declined = Array.isArray(e.attendees) && e.attendees.some((a: any) => a?.self === true && a?.responseStatus === "declined");
    const info: EventInfo = {
      title: String(e.summary || "(no title)"),
      ...startOf(e.start),
      plannable: state !== "cancelled" && state !== "missing" && !declined,
    };
    for (const id of [e.id, ...(Array.isArray(e.ids) ? e.ids : [])]) index.set(String(id), info);
  }
  return index;
}

/** Event ids from a note's `event` / `events` properties. */
export function noteEventIds(frontmatter: Record<string, unknown> | undefined): string[] {
  return ([] as unknown[])
    .concat(frontmatter?.event, frontmatter?.events)
    .filter((x): x is string => typeof x === "string" && ID.test(x.trim()))
    .map((x) => x.trim());
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * The task with its meeting attached: the nearest linked one that is today or ahead, else the latest past one.
 * A task without its own due date borrows the start of a meeting as a prep deadline: a timed one until it starts, an
 * all-day one through its day. Action items written during a meeting therefore get no date from it.
 */
export function withMeeting(task: Task, index: EventIndex, now: Date): Task {
  const ids: string[] = [];
  task.text.replace(CODE_OR_EVENT, (all, _code, _ticks, id) => (id && ids.push(id), all));
  const found = [...new Set([...ids, ...(task.noteEvents ?? [])])]
    .map((id) => index.get(id))
    .filter((e): e is EventInfo & { start: Date } => !!e?.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  if (!found.length) return task;

  const ahead = found.filter((e) => day(e.start) >= day(now));
  const open = (e: { start: Date; hasTime: boolean }) => (e.hasTime ? e.start > now : day(e.start) >= day(now));
  const meeting = ahead.find((e) => e.plannable && open(e)) ?? ahead.find((e) => e.plannable) ?? ahead[0] ?? found[found.length - 1];
  const out: Task = {
    ...task,
    text: task.text.replace(CODE_OR_EVENT, (all, code, _ticks, id) => (code || !index.has(id) ? all : "")).trim(),
    meeting: { title: meeting.title, start: meeting.start, hasTime: meeting.hasTime },
  };
  // a derived date must never reach recurrence (which rewrites [due::]) or override "intentionally undated"
  if (!task.due && !task.repeat && !task.anytime && !task.completed && meeting.plannable && open(meeting)) {
    out.due = meeting.start;
    out.hasTime = meeting.hasTime;
    out.dueFromEvent = true;
  }
  return out;
}
