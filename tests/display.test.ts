import { buildDisplay, DEFAULT_DISPLAY, defaultDisplay } from "../src/display";
import type { Task } from "../src/types";

const now = new Date(2026, 2, 10, 12, 0);
const day = (d: number) => new Date(2026, 2, d);
let n = 0;
const task = (o: Partial<Task> & { text: string }): Task => ({
  id: `x::${++n}`, due: day(10), hasTime: false, completed: false, status: "open", anytime: false,
  filePath: "a.md", fileName: "a", line: n, repeat: null, parentId: null, priority: null, tags: [], project: null, heading: null,
  ...o,
});
const shape = (s: { label: string; tasks: Task[] }[]) => s.map((x) => [x.label, x.tasks.map((t) => t.text)]);

describe("buildDisplay", () => {
  it("groups by date using the view's own sections by default", () => {
    const out = buildDisplay("today", [task({ text: "m", due: day(9) }), task({ text: "t" })], DEFAULT_DISPLAY, now);
    expect(shape(out)).toEqual([["Overdue", ["m"]], ["Today", ["t"]]]);
  });

  it("groups by note, alphabetically when sorted by note", () => {
    const out = buildDisplay("browse", [
      task({ text: "h", fileName: "home", filePath: "home.md" }),
      task({ text: "g", fileName: "garden", filePath: "garden.md" }),
    ], { group: "note", sort: "note" }, now);
    expect(shape(out)).toEqual([["garden", ["g"]], ["home", ["h"]]]);
  });

  it("groups by note and heading, so each source gets one header", () => {
    const out = buildDisplay("inbox", [
      task({ text: "k1", fileName: "Zahrada", filePath: "Zahrada.md", heading: "Ďalší krok", due: null }),
      task({ text: "p1", fileName: "TODO", filePath: "TODO.md", heading: "Pozemky KN", due: null }),
      task({ text: "k2", fileName: "Zahrada", filePath: "Zahrada.md", heading: "Ďalší krok", due: null }),
      task({ text: "k3", fileName: "Zahrada", filePath: "Zahrada.md", heading: null, due: null }),
    ], { group: "note", sort: "plan" }, now);
    expect(shape(out)).toEqual([
      ["Zahrada › Ďalší krok", ["k1", "k2"]],
      ["TODO › Pozemky KN", ["p1"]],
      ["Zahrada", ["k3"]],
    ]);
  });

  it("keeps notes that share a name apart", () => {
    const out = buildDisplay("browse", [
      task({ text: "one", fileName: "TODO", filePath: "work/TODO.md" }),
      task({ text: "two", fileName: "TODO", filePath: "home/TODO.md" }),
    ], { group: "note", sort: "plan" }, now);
    expect(out.map((s) => s.tasks.map((t) => t.text))).toEqual([["one"], ["two"]]);
  });

  it("drops the open note's name from its groups, keeping the heading", () => {
    const out = buildDisplay("browse", [
      task({ text: "under", filePath: "a.md", fileName: "a", heading: "Plots" }),
      task({ text: "bare", filePath: "a.md", fileName: "a", heading: null }),
      task({ text: "linked", filePath: "b.md", fileName: "b", heading: "Notes" }),
    ], { group: "note", sort: "plan" }, now, { hideNoteFor: "a.md" });
    expect(shape(out)).toEqual([["Plots", ["under"]], ["", ["bare"]], ["b › Notes", ["linked"]]]);
  });

  it("opens Inbox and Browse grouped by source, and Today and Upcoming by date", () => {
    expect(defaultDisplay("inbox")).toEqual({ group: "note", sort: "note" });
    expect(defaultDisplay("browse")).toEqual({ group: "note", sort: "note" });
    expect(defaultDisplay("today")).toEqual(DEFAULT_DISPLAY);
    expect(defaultDisplay("upcoming")).toEqual(DEFAULT_DISPLAY);
  });

  it("groups by folder, with unfiled tasks last", () => {
    const out = buildDisplay("browse", [
      task({ text: "loose" }),
      task({ text: "w", project: "Work" }),
    ], { group: "folder", sort: "plan" }, now);
    expect(shape(out)).toEqual([["Work", ["w"]], ["No folder", ["loose"]]]);
  });

  it("groups by tag, listing a task under each tag and untagged ones last", () => {
    const out = buildDisplay("browse", [
      task({ text: "both", tags: ["b", "a"] }),
      task({ text: "none" }),
    ], { group: "tag", sort: "plan" }, now);
    expect(shape(out)).toEqual([["a", ["both"]], ["b", ["both"]], ["No tag", ["none"]]]);
  });

  it("can show one flat list", () => {
    const out = buildDisplay("browse", [task({ text: "x", due: day(20) }), task({ text: "y", due: day(9) })], { group: "none", sort: "plan" }, now);
    expect(shape(out)).toEqual([["", ["y", "x"]]]);
  });

  it("sorts by priority inside each group", () => {
    const out = buildDisplay("today", [task({ text: "lo", priority: "low" }), task({ text: "hi", priority: "high" })], { group: "date", sort: "priority" }, now);
    expect(out[0].tasks.map((t) => t.text)).toEqual(["hi", "lo"]);
  });

  it("sorts by note order", () => {
    const out = buildDisplay("today", [
      task({ text: "b2", fileName: "b", line: 5 }),
      task({ text: "b1", fileName: "b", line: 1 }),
      task({ text: "a9", fileName: "a", line: 9 }),
    ], { group: "date", sort: "note" }, now);
    expect(out[0].tasks.map((t) => t.text)).toEqual(["a9", "b1", "b2"]);
  });
});

import { listWithInheritedPlan } from "../src/display";

describe("listWithInheritedPlan", () => {
  it("lets a subtask without its own plan take the nearest ancestor's", () => {
    const parent = task({ text: "parent", due: day(12), anytime: false });
    const child = task({ text: "child", due: null, parentId: parent.id });
    const grandchild = task({ text: "grandchild", due: null, parentId: child.id });
    const out = listWithInheritedPlan([parent, child, grandchild]);
    expect(out.map((t) => [t.text, t.due])).toEqual([
      ["parent", day(12)],
      ["child", day(12)],
      ["grandchild", day(12)],
    ]);
  });

  it("keeps a subtask's own dates", () => {
    const parent = task({ text: "parent", due: day(12) });
    const child = task({ text: "child", due: day(20), parentId: parent.id });
    expect(listWithInheritedPlan([parent, child])[1].due).toEqual(day(20));
  });

  it("does not touch tasks without a parent, or the originals", () => {
    const solo = task({ text: "solo", due: null });
    const parent = task({ text: "p", due: day(12) });
    const child = task({ text: "c", due: null, parentId: parent.id });
    const out = listWithInheritedPlan([solo, parent, child]);
    expect(out[0]).toBe(solo);
    expect(child.due).toBeNull();
  });
});

describe("listWithInheritedPlan and borrowed deadlines", () => {
  it("never hands a meeting's date down to a subtask, where recurrence could write it", () => {
    const parent = task({ text: "parent", due: day(12), dueFromEvent: true });
    const child = task({ text: "child", due: null, parentId: parent.id });
    expect(listWithInheritedPlan([parent, child])[1].due).toBeNull();
  });
});
