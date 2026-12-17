import { buildDisplay, DEFAULT_DISPLAY } from "../src/display";
import type { Task } from "../src/types";

const now = new Date(2026, 2, 10, 12, 0);
const day = (d: number) => new Date(2026, 2, d);
let n = 0;
const task = (o: Partial<Task> & { text: string }): Task => ({
  id: `x::${++n}`, due: day(10), hasTime: false, completed: false, status: "open", scheduled: null, anytime: false,
  filePath: "a.md", fileName: "a", line: n, repeat: null, parentId: null, priority: null, tags: [], project: null, heading: null,
  ...o,
});
const shape = (s: { label: string; tasks: Task[] }[]) => s.map((x) => [x.label, x.tasks.map((t) => t.text)]);

describe("buildDisplay", () => {
  it("groups by date using the view's own sections by default", () => {
    const out = buildDisplay("today", [task({ text: "m", due: day(9) }), task({ text: "t" })], DEFAULT_DISPLAY, now);
    expect(shape(out)).toEqual([["Overdue", ["m"]], ["Today", ["t"]]]);
  });

  it("groups by note, alphabetically", () => {
    const out = buildDisplay("all", [
      task({ text: "h", fileName: "home" }),
      task({ text: "g", fileName: "garden" }),
    ], { group: "note", sort: "plan" }, now);
    expect(shape(out)).toEqual([["garden", ["g"]], ["home", ["h"]]]);
  });

  it("groups by folder, with unfiled tasks last", () => {
    const out = buildDisplay("all", [
      task({ text: "loose" }),
      task({ text: "w", project: "Work" }),
    ], { group: "folder", sort: "plan" }, now);
    expect(shape(out)).toEqual([["Work", ["w"]], ["No folder", ["loose"]]]);
  });

  it("groups by tag, listing a task under each tag and untagged ones last", () => {
    const out = buildDisplay("all", [
      task({ text: "both", tags: ["b", "a"] }),
      task({ text: "none" }),
    ], { group: "tag", sort: "plan" }, now);
    expect(shape(out)).toEqual([["a", ["both"]], ["b", ["both"]], ["No tag", ["none"]]]);
  });

  it("can show one flat list", () => {
    const out = buildDisplay("all", [task({ text: "x", due: day(20) }), task({ text: "y", due: day(9) })], { group: "none", sort: "plan" }, now);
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
    const parent = task({ text: "parent", due: day(12), scheduled: day(11), anytime: false });
    const child = task({ text: "child", due: null, parentId: parent.id });
    const grandchild = task({ text: "grandchild", due: null, parentId: child.id });
    const out = listWithInheritedPlan([parent, child, grandchild]);
    expect(out.map((t) => [t.text, t.due, t.scheduled])).toEqual([
      ["parent", day(12), day(11)],
      ["child", day(12), day(11)],
      ["grandchild", day(12), day(11)],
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
