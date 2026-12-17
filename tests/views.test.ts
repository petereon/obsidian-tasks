import { buildView, type ViewId } from "../src/views";
import type { Task } from "../src/types";

const now = new Date(2026, 2, 10, 12, 0); // Tue 10 Mar 2026
const day = (d: number) => new Date(2026, 2, d);

let n = 0;
function task(o: Partial<Task> & { text: string }): Task {
  n += 1;
  return {
    id: `a.md::${n}`,
    due: null,
    hasTime: false,
    completed: false,
    status: "open",
    scheduled: null,
    anytime: false,
    filePath: "a.md",
    fileName: "a",
    line: n,
    repeat: null,
    parentId: null,
    priority: null,
    tags: [],
    project: null,
    heading: null,
    ...o,
  };
}

const texts = (view: ViewId, tasks: Task[]) =>
  Object.fromEntries(buildView(view, tasks, now).map((s) => [s.id, s.tasks.map((t) => t.text)]));

describe("Today view", () => {
  it("separates missed deadlines from what is planned for today", () => {
    const tasks = [
      task({ text: "missed", due: day(9) }),
      task({ text: "due today", due: day(10) }),
      task({ text: "planned earlier", scheduled: day(8) }),
      task({ text: "planned today", scheduled: day(10) }),
    ];
    expect(texts("today", tasks)).toEqual({
      overdue: ["missed"],
      today: ["planned earlier", "due today", "planned today"],
    });
  });

  it("does not call a past scheduled date overdue", () => {
    const sections = buildView("today", [task({ text: "x", scheduled: day(1) })], now);
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ id: "today", urgent: false });
  });

  it("flags only the overdue section as urgent", () => {
    const sections = buildView("today", [task({ text: "x", due: day(9) })], now);
    expect(sections[0]).toMatchObject({ id: "overdue", label: "Overdue", urgent: true });
  });

  it("treats a missed deadline as overdue even when planned for later", () => {
    const tasks = [task({ text: "late but replanned", scheduled: day(12), due: day(9) })];
    expect(texts("today", tasks)).toEqual({ overdue: ["late but replanned"] });
  });

  it("keeps a task planned today with a later deadline in Today", () => {
    expect(texts("today", [task({ text: "t", scheduled: day(10), due: day(15) })])).toEqual({ today: ["t"] });
  });

  it("excludes future, undated, waiting and closed tasks", () => {
    const tasks = [
      task({ text: "future", due: day(12) }),
      task({ text: "undated" }),
      task({ text: "waiting", due: day(9), status: "waiting" }),
      task({ text: "done", due: day(10), completed: true, status: "done" }),
    ];
    expect(buildView("today", tasks, now)).toEqual([]);
  });

  it("orders by planned day, then priority", () => {
    const tasks = [
      task({ text: "today high", scheduled: day(10), priority: "high" }),
      task({ text: "earlier low", scheduled: day(8), priority: "low" }),
      task({ text: "earlier high", scheduled: day(8), priority: "high" }),
    ];
    expect(texts("today", tasks).today).toEqual(["earlier high", "earlier low", "today high"]);
  });
});

describe("Upcoming view", () => {
  it("lists tasks planned or due after today in date order", () => {
    const tasks = [
      task({ text: "due 14", due: day(14) }),
      task({ text: "planned 12", scheduled: day(12) }),
      task({ text: "planned 11 due 20", scheduled: day(11), due: day(20) }),
    ];
    expect(texts("upcoming", tasks)).toEqual({ upcoming: ["planned 11 due 20", "planned 12", "due 14"] });
  });

  it("leaves out today's, overdue and undated tasks", () => {
    const tasks = [task({ text: "t", due: day(10) }), task({ text: "o", due: day(1) }), task({ text: "u" })];
    expect(buildView("upcoming", tasks, now)).toEqual([]);
  });
});

describe("Inbox", () => {
  const tasks = [
    task({ text: "new", priority: "low" }),
    task({ text: "new important", priority: "high" }),
    task({ text: "reviewed", anytime: true }),
    task({ text: "dated", due: day(20) }),
    task({ text: "blocked", status: "waiting" }),
  ];

  it("holds undated tasks nobody has processed, most important first", () => {
    expect(texts("inbox", tasks)).toEqual({ inbox: ["new important", "new"] });
  });

  it("keeps reviewed and waiting tasks out, so processing the inbox empties it", () => {
    expect(texts("inbox", [task({ text: "reviewed", anytime: true }), task({ text: "blocked", status: "waiting" })])).toEqual({});
  });
});

describe("All view", () => {
  it("separates reviewed-undated (Anytime) from waiting tasks", () => {
    const tasks = [task({ text: "parked", anytime: true }), task({ text: "blocked", status: "waiting", anytime: true })];
    expect(texts("browse", tasks)).toEqual({ anytime: ["parked"], waiting: ["blocked"] });
  });

  it("shows every open task grouped by what to do with it", () => {
    const tasks = [
      task({ text: "w", status: "waiting" }),
      task({ text: "any", anytime: true }),
      task({ text: "inb" }),
      task({ text: "up", due: day(20) }),
      task({ text: "tod", due: day(10) }),
      task({ text: "ovr", due: day(2) }),
      task({ text: "done", completed: true, status: "done" }),
    ];
    const sections = buildView("browse", tasks, now);
    expect(sections.map((s) => s.id)).toEqual(["overdue", "today", "upcoming", "inbox", "anytime", "waiting"]);
    expect(sections.map((s) => s.tasks[0].text)).toEqual(["ovr", "tod", "up", "inb", "any", "w"]);
  });
});
