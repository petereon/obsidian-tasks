/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import { AppContext } from "../src/components/AppContext";
import { TaskPanel } from "../src/components/TaskPanel";
import { TaskStore } from "../src/TaskStore";

const fakeApp = { vault: {}, workspace: {} } as unknown as App;

function renderEmpty() {
  render(
    <AppContext.Provider value={fakeApp}>
      <TaskPanel store={new TaskStore()} onRefresh={async () => {}} />
    </AppContext.Provider>
  );
}

describe("TaskPanel empty states", () => {
  it("points at Quick add when there is nothing to do", () => {
    renderEmpty();
    expect(screen.getByText("Nothing to do. Add a task with Quick add.")).not.toBeNull();
  });

  it("explains an empty History", () => {
    renderEmpty();
    fireEvent.click(screen.getByRole("tab", { name: "History" }));
    expect(screen.getByText(/Nothing completed yet/)).not.toBeNull();
  });

  it("names the search when nothing matches", () => {
    renderEmpty();
    fireEvent.change(screen.getByPlaceholderText("Search tasks..."), { target: { value: "milk" } });
    expect(screen.getByText('No tasks match "milk".')).not.toBeNull();
  });
});
