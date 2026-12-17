/** @jest-environment jsdom */
import { fireEvent, screen, within } from "@testing-library/react";
import { day, makeTask, NOW, renderPanel } from "./helpers/panel";

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

const tab = (name: RegExp | string) => screen.getByRole("tab", { name });
const openSearch = () => fireEvent.click(screen.getByRole("button", { name: "Search" }));
const section = (name: string) => {
  const label = Array.from(document.querySelectorAll(".tasks-section__label")).find((l) => l.textContent === name);
  return (label as Element).closest(".tasks-section") as HTMLElement;
};

describe("views", () => {
  it("opens on Today, showing missed deadlines and today's plan in separate sections", () => {
    renderPanel([
      makeTask({ text: "Missed it", due: day(9) }),
      makeTask({ text: "Due now", due: day(10) }),
      makeTask({ text: "Planned earlier", scheduled: day(8) }),
      makeTask({ text: "Far away", due: day(20) }),
    ]);
    expect(tab("Today").getAttribute("aria-selected")).toBe("true");
    expect(within(section("Overdue")).getByText("Missed it")).not.toBeNull();
    expect(within(section("Today")).getByText("Due now")).not.toBeNull();
    expect(within(section("Today")).getByText("Planned earlier")).not.toBeNull();
    expect(screen.queryByText("Far away")).toBeNull();
  });

  it("switches views by intent", () => {
    renderPanel([
      makeTask({ text: "Later thing", due: day(20) }),
      makeTask({ text: "Unsorted thing" }),
      makeTask({ text: "Parked thing", anytime: true }),
      makeTask({ text: "Blocked thing", status: "waiting" }),
    ]);
    fireEvent.click(tab("Upcoming"));
    expect(screen.getByText("Later thing")).not.toBeNull();
    fireEvent.click(tab(/^Inbox/));
    expect(screen.getByText("Unsorted thing")).not.toBeNull();
    expect(screen.queryByText("Parked thing")).toBeNull();
    fireEvent.click(tab("Browse"));
    for (const t of ["Later thing", "Unsorted thing", "Parked thing", "Blocked thing"]) {
      expect(screen.getByText(t)).not.toBeNull();
    }
  });

  it("shows how many tasks are waiting to be triaged on the Inbox tab", () => {
    renderPanel([makeTask({ text: "a" }), makeTask({ text: "b" }), makeTask({ text: "c", anytime: true })]);
    expect(within(tab(/^Inbox/)).getByText("2")).not.toBeNull();
  });
});

describe("scope", () => {
  const tasks = () => [
    makeTask({ text: "In this note", filePath: "a.md", fileName: "a", due: day(10) }),
    makeTask({ text: "Linking here", filePath: "b.md", fileName: "b", due: day(10) }),
    makeTask({ text: "Elsewhere", filePath: "c.md", fileName: "c", due: day(10) }),
  ];

  it("Vault shows everything", () => {
    renderPanel(tasks(), { activePath: "a.md" });
    expect(screen.getByText("Elsewhere")).not.toBeNull();
  });

  it("This note narrows every view to the open note and notes linking to it", () => {
    renderPanel(tasks(), { activePath: "a.md", resolvedLinks: { "b.md": { "a.md": 1 } } });
    fireEvent.click(screen.getByRole("button", { name: "This note" }));
    expect(screen.getByText("In this note")).not.toBeNull();
    expect(screen.getByText("Linking here")).not.toBeNull();
    expect(screen.queryByText("Elsewhere")).toBeNull();
  });

  it("asks for an open note when there is none", () => {
    renderPanel(tasks(), { activePath: null });
    fireEvent.click(screen.getByRole("button", { name: "This note" }));
    expect(screen.getByText("Open a note to see its tasks.")).not.toBeNull();
  });
});

describe("empty states", () => {
  it.each([
    ["Today", "Nothing due or planned for today."],
    ["Upcoming", "Nothing scheduled ahead."],
    [/^Inbox/, "Inbox is empty. Capture a task with +."],
    ["Browse", "Nothing to do. Add a task with +."],
  ])("explains an empty %s view", (name, message) => {
    renderPanel([]);
    fireEvent.click(tab(name));
    expect(screen.getByText(message)).not.toBeNull();
  });

  it("names the search when nothing matches", () => {
    renderPanel([makeTask({ text: "Buy milk", due: day(10) })]);
    openSearch();
    fireEvent.change(screen.getByPlaceholderText("Search tasks..."), { target: { value: "zzz" } });
    expect(screen.getByText('No tasks match "zzz".')).not.toBeNull();
  });
});

describe("search", () => {
  it("starts as an icon on the scope row and opens an input when clicked", () => {
    renderPanel([makeTask({ text: "Buy milk", due: day(10) })]);
    expect(screen.queryByPlaceholderText("Search tasks...")).toBeNull();
    const button = screen.getByRole("button", { name: "Search" });
    expect(button.closest(".tasks-panel__bar")).toBe(screen.getByRole("group", { name: "Scope" }).closest(".tasks-panel__bar"));
    fireEvent.click(button);
    expect(screen.getByPlaceholderText("Search tasks...")).toBe(document.activeElement);
  });

  it("closes and clears on Escape", () => {
    renderPanel([makeTask({ text: "Buy milk", due: day(10) })]);
    openSearch();
    const input = screen.getByPlaceholderText("Search tasks...");
    fireEvent.change(input, { target: { value: "zzz" } });
    expect(screen.getByText('No tasks match "zzz".')).not.toBeNull();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByPlaceholderText("Search tasks...")).toBeNull();
    expect(screen.getByText("Buy milk")).not.toBeNull();
  });

  it("understands operators", () => {
    renderPanel([
      makeTask({ text: "Prune roses", due: day(10), tags: ["garden"] }),
      makeTask({ text: "Pay rent", due: day(10), tags: ["home"] }),
    ]);
    openSearch();
    fireEvent.change(screen.getByPlaceholderText("Search tasks..."), { target: { value: "tag:garden" } });
    expect(screen.getByText("Prune roses")).not.toBeNull();
    expect(screen.queryByText("Pay rent")).toBeNull();
  });
});

describe("display options and history", () => {
  const open = () => fireEvent.click(screen.getByRole("button", { name: "Display options" }));

  it("groups by note on request", () => {
    renderPanel([
      makeTask({ text: "One", due: day(10), filePath: "garden.md", fileName: "garden" }),
      makeTask({ text: "Two", due: day(10), filePath: "home.md", fileName: "home" }),
    ]);
    open();
    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "note" } });
    expect(within(section("garden")).getByText("One")).not.toBeNull();
    expect(within(section("home")).getByText("Two")).not.toBeNull();
  });

  it("sorts by priority on request", () => {
    renderPanel([
      makeTask({ text: "Low one", due: day(10), priority: "low" }),
      makeTask({ text: "High one", due: day(10), priority: "high" }),
    ]);
    open();
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "priority" } });
    const rows = screen.getAllByText(/ one$/).map((e) => e.textContent);
    expect(rows).toEqual(["High one", "Low one"]);
  });

  it("keeps History one step away in the options menu", () => {
    renderPanel([makeTask({ text: "Finished", completed: true, status: "done", completedAt: new Date(2026, 2, 9, 10, 0) })]);
    open();
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(screen.getByText("Finished")).not.toBeNull();
  });
});

describe("source groups", () => {
  const inbox = () => [
    makeTask({ text: "One", fileName: "Zahrada", filePath: "Zahrada.md", heading: "Ďalší krok" }),
    makeTask({ text: "Two", fileName: "Zahrada", filePath: "Zahrada.md", heading: "Ďalší krok" }),
    makeTask({ text: "Three", fileName: "TODO", filePath: "TODO.md", heading: "Pozemky KN" }),
  ];

  it("groups the Inbox by source, with a count, instead of repeating the source on every row", () => {
    renderPanel(inbox());
    fireEvent.click(tab(/^Inbox/));
    const group = section("Zahrada › Ďalší krok");
    expect(within(group).getByText("2")).not.toBeNull();
    expect(within(group).getByText("One")).not.toBeNull();
    expect(within(group).getByText("Two")).not.toBeNull();
    expect(within(section("TODO › Pozemky KN")).getByText("Three")).not.toBeNull();
    expect(screen.getAllByText("Zahrada › Ďalší krok")).toHaveLength(1);
  });

  it("groups Browse by source too", () => {
    renderPanel(inbox());
    fireEvent.click(tab("Browse"));
    expect(within(section("TODO › Pozemky KN")).getByText("Three")).not.toBeNull();
  });

  it("keeps each task's own source on Today, where notes are mixed", () => {
    renderPanel([
      makeTask({ text: "Mine", fileName: "x", filePath: "x.md", heading: "H", due: day(10) }),
      makeTask({ text: "Yours", fileName: "y", filePath: "y.md", due: day(10) }),
    ]);
    expect(screen.getByText("x › H")).not.toBeNull();
    expect(screen.getByText("y")).not.toBeNull();
  });

  it("drops the note name inside This note, keeping headings, but not for linking notes", () => {
    renderPanel(
      [
        makeTask({ text: "Under heading", fileName: "a", filePath: "a.md", heading: "Plots" }),
        makeTask({ text: "No heading", fileName: "a", filePath: "a.md" }),
        makeTask({ text: "Linked", fileName: "b", filePath: "b.md", heading: "Ideas" }),
      ],
      { activePath: "a.md", resolvedLinks: { "b.md": { "a.md": 1 } } }
    );
    fireEvent.click(tab(/^Inbox/));
    fireEvent.click(screen.getByRole("button", { name: "This note" }));
    expect(within(section("Plots")).getByText("Under heading")).not.toBeNull();
    expect(within(section("b › Ideas")).getByText("Linked")).not.toBeNull();
    expect(screen.getByText("No heading")).not.toBeNull();
    expect(screen.queryByText("a")).toBeNull();
    expect(screen.queryByText("a › Plots")).toBeNull();
  });

  it("shows only the heading on a Today row inside This note", () => {
    renderPanel([makeTask({ text: "Mine", fileName: "a", filePath: "a.md", heading: "Plots", due: day(10) })], { activePath: "a.md" });
    fireEvent.click(screen.getByRole("button", { name: "This note" }));
    expect(screen.getByText("Plots")).not.toBeNull();
    expect(screen.queryByText("a › Plots")).toBeNull();
  });
});

describe("the add button", () => {
  const add = () => screen.getByRole("button", { name: "Add task" });

  it("says where a new task will go in Vault scope", () => {
    renderPanel([], { quickAddDestination: () => "Inbox.md" });
    expect(add().getAttribute("title")).toBe("Add task to Inbox.md");
  });

  it("asks for the configured destination in Vault scope", () => {
    const onQuickAdd = jest.fn();
    renderPanel([], { onQuickAdd, quickAddDestination: () => "Inbox.md" });
    fireEvent.click(add());
    expect(onQuickAdd.mock.calls[0][0]).toBeUndefined();
  });

  it("adds to the open note in This note scope", () => {
    const onQuickAdd = jest.fn();
    renderPanel([], { activePath: "notes/Garden.md", onQuickAdd, quickAddDestination: () => "Inbox.md" });
    fireEvent.click(screen.getByRole("button", { name: "This note" }));
    expect(add().getAttribute("title")).toBe("Add task to Garden");
    fireEvent.click(add());
    expect(onQuickAdd).toHaveBeenCalledWith("current");
  });
});
