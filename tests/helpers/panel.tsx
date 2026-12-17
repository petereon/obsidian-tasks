import { act, render } from "@testing-library/react";
import React from "react";
import { TFile, type App } from "obsidian";
import { AppContext } from "../../src/components/AppContext";
import { TaskPanel } from "../../src/components/TaskPanel";
import { TaskStore } from "../../src/TaskStore";
import { formatDueAnnotation } from "../../src/dueDate";
import { formatScheduledAnnotation } from "../../src/scheduled";
import { STATUS_CHAR } from "../../src/status";
import type { Task } from "../../src/types";

export const NOW = new Date(2026, 2, 10, 12, 0); // Tue 10 Mar 2026
export const day = (d: number) => new Date(2026, 2, d);

let counter = 0;
export function makeTask(o: Partial<Task> & { text: string }): Task {
  counter += 1;
  return {
    id: `${o.filePath ?? "a.md"}::${counter}`,
    due: null,
    hasTime: false,
    completed: false,
    status: "open",
    scheduled: null,
    anytime: false,
    filePath: "a.md",
    fileName: "a",
    line: counter,
    repeat: null,
    parentId: null,
    priority: null,
    tags: [],
    project: null,
    heading: null,
    ...o,
  };
}

export interface PanelOptions {
  activePath?: string | null;
  resolvedLinks?: Record<string, Record<string, number>>;
  onQuickAdd?: (target?: "current") => void;
  quickAddDestination?: () => string;
  onRefresh?: () => Promise<void>;
}

export function renderPanel(tasks: Task[], opts: PanelOptions = {}) {
  const writes: string[] = [];
  const openFile = jest.fn(async () => {});
  // A persistent document per file, so successive writes build on each other.
  const docs = new Map<string, string[]>();
  for (const t of tasks) {
    const doc = docs.get(t.filePath) ?? [];
    const ann = [
      t.due ? formatDueAnnotation(t.due, t.hasTime) : "",
      t.scheduled ? formatScheduledAnnotation(t.scheduled) : "",
      t.anytime ? "[anytime::]" : "",
    ].filter(Boolean);
    doc[t.line] = [`- [${STATUS_CHAR[t.status]}] ${t.text}`, ...ann].join(" ");
    docs.set(t.filePath, doc);
  }
  const app = {
    vault: {
      getAbstractFileByPath: (p: string) => new TFile(p),
      process: jest.fn(async (file: TFile, fn: (c: string) => string) => {
        const before = (docs.get(file.path) ?? []).map((l) => l ?? "");
        const after = fn(before.join("\n")).split("\n");
        docs.set(file.path, after);
        const changed = after.filter((l, i) => l !== before[i]);
        if (changed.length) writes.push(changed.join("\n"));
        return after.join("\n");
      }),
    },
    workspace: {
      getLeaf: () => ({ openFile }),
      getActiveFile: () => (opts.activePath ? new TFile(opts.activePath) : null),
      on: () => ({}),
      offref: () => {},
    },
    metadataCache: { resolvedLinks: opts.resolvedLinks ?? {} },
  } as unknown as App;

  const store = new TaskStore();
  const byFile = new Map<string, Task[]>();
  for (const t of tasks) byFile.set(t.filePath, [...(byFile.get(t.filePath) ?? []), t]);
  for (const [path, list] of byFile) store.updateFile(path, list);

  const utils = render(
    <AppContext.Provider value={app}>
      <TaskPanel store={store} onRefresh={opts.onRefresh ?? (async () => {})} onQuickAdd={opts.onQuickAdd} quickAddDestination={opts.quickAddDestination} />
    </AppContext.Provider>
  );
  return { ...utils, app, store, writes, openFile, act };
}
