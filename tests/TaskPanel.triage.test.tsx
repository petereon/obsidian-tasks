/** @jest-environment jsdom */
import { fireEvent, screen } from "@testing-library/react";
import { day, makeTask, NOW, renderPanel } from "./helpers/panel";

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

const inbox = () => fireEvent.click(screen.getByRole("tab", { name: /^Inbox/ }));
const start = () => fireEvent.click(screen.getByRole("button", { name: "Triage inbox" }));
const flush = () => Promise.resolve();

describe("triage", () => {
  const two = () => [makeTask({ text: "First", line: 0 }), makeTask({ text: "Second", line: 1 })];

  it("walks the inbox one task at a time", async () => {
    const { writes } = renderPanel(two());
    inbox();
    start();
    expect(screen.getByText("1 of 2")).not.toBeNull();
    expect(screen.getByText("First")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Today/ }));
    await flush();
    expect(writes[0]).toBe("- [ ] First [scheduled:: 2026-03-10]");
    expect(screen.getByText("2 of 2")).not.toBeNull();
    expect(screen.getByText("Second")).not.toBeNull();
  });

  it("works from the keyboard", async () => {
    const { writes } = renderPanel(two());
    inbox();
    start();
    const box = document.querySelector(".tasks-triage") as HTMLElement;
    fireEvent.keyDown(box, { key: "a" });
    fireEvent.keyDown(box, { key: "w" });
    await flush();
    expect(writes[0]).toBe("- [ ] First [anytime::]");
    expect(writes[1]).toBe("- [?] Second");
    expect(screen.getByText("Inbox cleared.")).not.toBeNull();
  });

  it("can skip a task without changing it", async () => {
    const { writes } = renderPanel(two());
    inbox();
    start();
    fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    await flush();
    expect(writes).toHaveLength(0);
    expect(screen.getByText("Second")).not.toBeNull();
  });

  it("leaves triage with Escape", () => {
    renderPanel(two());
    inbox();
    start();
    fireEvent.keyDown(document.querySelector(".tasks-triage") as HTMLElement, { key: "Escape" });
    expect(document.querySelector(".tasks-triage")).toBeNull();
  });
});

describe("overdue", () => {
  it("can be rescheduled all at once", async () => {
    const { writes } = renderPanel([
      makeTask({ text: "Late one", due: day(8), line: 0 }),
      makeTask({ text: "Late two", due: day(9), line: 1 }),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Reschedule all overdue" }));
    fireEvent.click(screen.getByRole("button", { name: "Move all overdue to tomorrow" }));
    await flush();
    await flush();
    expect(writes).toHaveLength(2);
    expect(writes[0]).toBe("- [ ] Late one [due:: 2026-03-11] [scheduled:: 2026-03-11]");
    expect(writes[1]).toBe("- [ ] Late two [due:: 2026-03-11] [scheduled:: 2026-03-11]");
  });
});

describe("capture", () => {
  it("has an add button that opens quick add", () => {
    const onQuickAdd = jest.fn();
    renderPanel([], { onQuickAdd });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
  });
});
