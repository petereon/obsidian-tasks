import { indexEvents, noteEventIds, withMeeting } from "../src/events";
import { TaskStore } from "../src/TaskStore";
import { parseTasksFromFile } from "../src/TaskParser";
import type { Task } from "../src/types";

const at = (d: number, h = 0, mi = 0) => new Date(2026, 11, d, h, mi);
const now = at(22, 9);
const record = (id: string, start: unknown, extra: Record<string, unknown> = {}) => ({ id, ids: [], summary: `Meeting ${id.slice(-1)}`, start, remote: { state: "active" }, ...extra });
const index = indexEvents({
  events: [
    record("evt-aaaaaaaa", { dateTime: at(23, 10).toISOString() }),
    record("evt-bbbbbbbb", { dateTime: at(15, 10).toISOString() }, { ids: ["evt-cccccccc"] }),
    record("evt-dddddddd", { date: "2026-12-22" }),
    record("evt-eeeeeeee", { dateTime: at(24, 10) }, { attendees: [{ self: true, responseStatus: "declined" }] }),
    record("evt-ffffffff", { date: new Date(Date.UTC(2026, 11, 28)) }, { remote: { state: "cancelled" } }),
    null,
    { id: 5 },
  ],
});
const task = (text: string, extra: Partial<Task> = {}): Task => ({
  id: "a.md::0", text, due: null, hasTime: false, completed: false, status: "open", anytime: false,
  filePath: "a.md", fileName: "a", line: 0, repeat: null, parentId: null, priority: null, tags: [], project: null, heading: null, ...extra,
});

describe("indexEvents", () => {
  it("reads timed, all-day and Date-valued starts, resolves merged ids, ignores junk", () => {
    expect(index.get("evt-aaaaaaaa")).toEqual({ title: "Meeting a", start: at(23, 10), hasTime: true, plannable: true });
    expect(index.get("evt-cccccccc")).toBe(index.get("evt-bbbbbbbb"));
    expect(index.get("evt-dddddddd")).toMatchObject({ start: at(22), hasTime: false });
    expect(index.get("evt-ffffffff")).toMatchObject({ start: at(28), plannable: false });
    expect(index.get("evt-eeeeeeee")?.plannable).toBe(false);
    expect(indexEvents(null).size).toBe(0);
    expect(indexEvents({ events: "no" }).size).toBe(0);
  });
});

describe("withMeeting", () => {
  it("labels the task, drops the raw reference and borrows the start of an upcoming meeting as its deadline", () => {
    const t = withMeeting(task("Send numbers [event:: evt-aaaaaaaa]"), index, now);
    expect(t).toMatchObject({ text: "Send numbers", due: at(23, 10), hasTime: true, dueFromEvent: true, meeting: { title: "Meeting a" } });
  });

  it("keeps the label but borrows nothing once the meeting day has passed", () => {
    const t = withMeeting(task("Follow up [event:: evt-bbbbbbbb]"), index, now);
    expect(t.meeting?.title).toBe("Meeting b");
    expect(t.due).toBeNull();
  });

  it("uses the note's events, preferring the nearest one still ahead", () => {
    const t = withMeeting(task("Prepare", { noteEvents: ["evt-aaaaaaaa", "evt-bbbbbbbb", "evt-dddddddd"] }), index, now);
    expect(t).toMatchObject({ due: at(22), hasTime: false, meeting: { title: "Meeting d" } });
  });

  it("borrows no deadline from a timed meeting that has started, and takes a later one the same day", () => {
    const today = indexEvents({ events: [
      record("evt-gggggggg", { dateTime: at(22, 8).toISOString() }),
      record("evt-hhhhhhhh", { dateTime: at(22, 16).toISOString() }),
    ] });
    const during = withMeeting(task("send notes", { noteEvents: ["evt-gggggggg"] }), today, now);
    expect(during.meeting?.title).toBe("Meeting g");
    expect(during.due).toBeNull();
    const both = withMeeting(task("prepare", { noteEvents: ["evt-gggggggg", "evt-hhhhhhhh"] }), today, now);
    expect(both).toMatchObject({ due: at(22, 16), meeting: { title: "Meeting h" } });
  });

  it("treats any matching run of backticks as code", () => {
    for (const text of ["doc ``[event:: evt-aaaaaaaa]`` syntax", "a ``x ` [event:: evt-aaaaaaaa]`` b"]) {
      const t = task(text);
      expect(withMeeting(t, index, now)).toBe(t);
    }
    const unmatched = withMeeting(task("a `` b [event:: evt-aaaaaaaa]"), index, now);
    expect(unmatched).toMatchObject({ text: "a `` b", meeting: { title: "Meeting a" } });
  });

  it("never replaces an own due date, nor dates recurring, anytime, completed or declined-meeting tasks", () => {
    const ref = "x [event:: evt-aaaaaaaa]";
    expect(withMeeting(task(ref, { due: at(30) }), index, now).due).toEqual(at(30));
    expect(withMeeting(task(ref, { repeat: { count: 1, unit: "week" } }), index, now).due).toBeNull();
    expect(withMeeting(task(ref, { anytime: true }), index, now).due).toBeNull();
    expect(withMeeting(task(ref, { completed: true, status: "done" }), index, now).due).toBeNull();
    expect(withMeeting(task("x [event:: evt-eeeeeeee]"), index, now).due).toBeNull();
  });

  it("leaves tasks alone when nothing matches, and references inside code untouched", () => {
    const plain = task("Buy milk [event:: evt-zzzzzzzz] `[event:: evt-aaaaaaaa]`");
    expect(withMeeting(plain, index, now)).toBe(plain);
  });
});

describe("note events", () => {
  it("reads event and events properties", () => {
    expect(noteEventIds({ event: "evt-aaaaaaaa", events: ["evt-bbbbbbbb", "nope", 3] })).toEqual(["evt-aaaaaaaa", "evt-bbbbbbbb"]);
    expect(noteEventIds(undefined)).toEqual([]);
  });

  it("are carried onto the parsed tasks", () => {
    const items = [{ position: { start: { line: 0, col: 0, offset: 0 }, end: { line: 0, col: 0, offset: 0 } }, parent: -1, task: " " }];
    const [t] = parseTasksFromFile("a.md", "- [ ] hi", items, { project: null, headings: [], events: ["evt-aaaaaaaa"] });
    expect(t.noteEvents).toEqual(["evt-aaaaaaaa"]);
  });
});

describe("TaskStore with events", () => {
  it("decorates all tasks, keeps the file's own tasks raw, and notifies", () => {
    const store = new TaskStore();
    store.updateFile("a.md", [task("x [event:: evt-bbbbbbbb]")]);
    let calls = 0;
    store.subscribe(() => calls++);
    store.setEvents(index);
    expect(calls).toBe(1);
    expect(store.getAllTasks()[0].meeting?.title).toBe("Meeting b");
    expect(store.getFileTasks("a.md")[0].meeting).toBeUndefined();
  });
});
