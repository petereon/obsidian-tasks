/** @jest-environment jsdom */
import { fireEvent, screen } from "@testing-library/react";
import { day, makeTask, NOW, renderPanel } from "./helpers/panel";

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

const search = () => screen.getByPlaceholderText("Search tasks...") as HTMLInputElement;

describe("a task row", () => {
  it("puts the source note and heading under the title, not beside it", () => {
    renderPanel([makeTask({ text: "Poslať predstavu", due: day(10), fileName: "Zahrada Vranovice", filePath: "Zahrada Vranovice.md", heading: "TODO" })]);
    const title = screen.getByText("Poslať predstavu");
    const source = screen.getByText("Zahrada Vranovice › TODO");
    expect(title.closest(".tasks-item__main")).toBe(source.closest(".tasks-item__main"));
    expect(title.closest(".tasks-item__title")).not.toBe(source.closest(".tasks-item__title"));
  });

  it("opens the note at the task's line from the source", () => {
    const { openFile } = renderPanel([makeTask({ text: "Thing", due: day(10), line: 7 })]);
    fireEvent.click(screen.getByText("a"));
    expect(openFile).toHaveBeenCalledWith(expect.anything(), { eState: { line: 7 } });
  });

  it("renders code spans as code, without the backticks", () => {
    const { container } = renderPanel([makeTask({ text: "Send to `korcak@vranovice.eu` today", due: day(10) })]);
    expect(container.querySelector("code")?.textContent).toBe("korcak@vranovice.eu");
    expect(container.textContent).not.toContain("`");
  });

  it("turns a tag into a chip that searches for it", () => {
    renderPanel([makeTask({ text: "Prune roses #garden", due: day(10) })]);
    fireEvent.click(screen.getByRole("button", { name: "#garden" }));
    expect(search().value).toBe("tag:garden");
  });

  it("shows Tasks-plugin dates as readable chips", () => {
    renderPanel([makeTask({ text: "Pay rent 📅 2026-03-12", due: day(10) })]);
    expect(screen.getByText("due Mar 12")).not.toBeNull();
  });

  it("offers one-click planning for today and tomorrow", async () => {
    const { writes } = renderPanel([makeTask({ text: "Thing", due: day(10), line: 0 })]);
    fireEvent.click(screen.getByRole("button", { name: "Plan for tomorrow" }));
    await Promise.resolve();
    expect(writes[0]).toBe("- [ ] Thing [due:: 2026-03-11] [scheduled:: 2026-03-11]");
  });

  it("marks a waiting task and shows why it is quiet", () => {
    renderPanel([makeTask({ text: "Ask the owner", status: "waiting" })]);
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    expect(screen.getByText("Waiting", { selector: ".tasks-chip" })).not.toBeNull();
  });
});

describe("subtasks", () => {
  const family = () => {
    const parent = makeTask({ text: "Measure both plots", due: day(10), line: 0 });
    const open = makeTask({ text: "Smaller plot", parentId: parent.id, line: 1 });
    const done = makeTask({ text: "Bigger plot", parentId: parent.id, line: 2, completed: true, status: "done", completedAt: new Date(2026, 2, 9, 9, 0) });
    return [parent, open, done];
  };

  it("hides completed subtasks behind a count and shows progress on the parent", () => {
    renderPanel(family());
    expect(screen.getByText("Smaller plot")).not.toBeNull();
    expect(screen.queryByText("Bigger plot")).toBeNull();
    expect(screen.getByRole("button", { name: "Subtasks: 1 of 2 done" }).textContent).toBe("1/2");
    fireEvent.click(screen.getByRole("button", { name: "Show 1 completed" }));
    expect(screen.getByText("Bigger plot")).not.toBeNull();
  });

  it("collapses all subtasks from the progress badge", () => {
    renderPanel(family());
    fireEvent.click(screen.getByRole("button", { name: "Subtasks: 1 of 2 done" }));
    expect(screen.queryByText("Smaller plot")).toBeNull();
  });

  it("lists a subtask on its own with its parent as a breadcrumb in a flat list", () => {
    renderPanel(family());
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "none" } });
    expect(screen.getByText("a › Measure both plots")).not.toBeNull();
  });
});
