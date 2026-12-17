/** @jest-environment jsdom */
import { act, fireEvent, screen } from "@testing-library/react";
import { COMPLETE_DELAY_MS } from "../src/components/TaskPanel";
import { day, makeTask, NOW, renderPanel } from "./helpers/panel";

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name: `Complete: ${name}` }));
const wait = async () => {
  await act(async () => {
    jest.advanceTimersByTime(COMPLETE_DELAY_MS + 10);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
};

describe("completing a task", () => {
  it("waits for the Undo window before writing, and leaves the row where it is", async () => {
    const { writes } = renderPanel([makeTask({ text: "Buy milk", due: day(10), line: 0 })]);
    tick("Buy milk");
    expect(writes).toHaveLength(0);
    expect(screen.getByText("Buy milk")).not.toBeNull();
    expect((screen.getByRole("checkbox", { name: "Complete: Buy milk" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Buy milk");
    await wait();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toBe("- [x] Buy milk [due:: 2026-03-10] [done:: 2026-03-10 12:00]");
  });

  it("writes nothing when Undo is pressed", async () => {
    const { writes } = renderPanel([makeTask({ text: "Buy milk", due: day(10), line: 0 })]);
    tick("Buy milk");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await wait();
    expect(writes).toHaveLength(0);
    expect((screen.getByRole("checkbox", { name: "Complete: Buy milk" }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("treats unticking during the window as Undo", async () => {
    const { writes } = renderPanel([makeTask({ text: "Buy milk", due: day(10), line: 0 })]);
    tick("Buy milk");
    tick("Buy milk");
    await wait();
    expect(writes).toHaveLength(0);
  });

  it("finishes the parent when its last subtask is done", async () => {
    const parent = makeTask({ text: "Plots", due: day(10), line: 0 });
    const child = makeTask({ text: "Smaller plot", parentId: parent.id, line: 1 });
    const { writes } = renderPanel([parent, child]);
    tick("Smaller plot");
    await wait();
    expect(writes.some((w) => w.includes("- [x] Smaller plot"))).toBe(true);
    expect(writes.some((w) => w.includes("- [x] Plots"))).toBe(true);
  });
});

describe("completed tasks", () => {
  it("collect in a closed section at the bottom of the view", () => {
    renderPanel([
      makeTask({ text: "Open one", due: day(10) }),
      makeTask({ text: "Finished one", completed: true, status: "done", completedAt: new Date(2026, 2, 10, 9, 0) }),
    ]);
    const hidden = () => screen.getByText("Finished one").closest("[inert]") !== null;
    expect(hidden()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Completed today/ }));
    expect(hidden()).toBe(false);
  });
});
