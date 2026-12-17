import React, { useEffect, useMemo, useRef, useState } from "react";
import { Notice, TFile, setIcon, type App } from "obsidian";
import type { Task } from "../types";
import type { TaskStore } from "../TaskStore";
import { advanceRecurringTask, scheduleTask, toggleTask, toggleTaskCascade } from "../TaskToggler";
import { nextOccurrence } from "../Recurrence";
import { formatDue } from "../formatDue";
import { matchesQuery } from "../searchQuery";
import { resolveNaturalDate } from "../naturalDate";
import { splitByNote } from "../thisNote";
import { buildDisplay, defaultDisplay, listWithInheritedPlan, type Display, type GroupBy, type SortBy } from "../display";
import { buildView, type ViewId } from "../views";
import { HistoryView } from "./HistoryView";
import { Section } from "./Section";
import { Triage } from "./Triage";
import { PanelContext } from "./PanelContext";
import { useApp } from "./AppContext";

type Mode = ViewId | "history";
type Scope = "vault" | "note";

const TABS: { view: ViewId; label: string; icon: string }[] = [
  { view: "today", label: "Today", icon: "calendar-check" },
  { view: "upcoming", label: "Upcoming", icon: "calendar-clock" },
  { view: "inbox", label: "Inbox", icon: "inbox" },
  { view: "browse", label: "Browse", icon: "layers" },
];

const EMPTY: Record<ViewId, string> = {
  today: "Nothing due or planned for today.",
  upcoming: "Nothing scheduled ahead.",
  inbox: "Inbox is empty. Capture a task with +.",
  browse: "Nothing to do. Add a task with +.",
};

/** How long a ticked task waits, with Undo on offer, before the file is written. */
export const COMPLETE_DELAY_MS = 3000;

function UiIcon({ name, className = "tasks-panel__tab-icon" }: { name: string; className?: string }) {
  return <span className={className} ref={(el) => { if (el) setIcon(el, name); }} />;
}

export type DisplayPrefs = Partial<Record<Mode, Display>>;

interface Props {
  store: TaskStore;
  onRefresh: () => Promise<void>;
  /** Opens the quick-add flow; "current" asks for the open note regardless of settings. */
  onQuickAdd?: (target?: "current") => void;
  /** Where quick add puts a task in Vault scope, for the button's tooltip. */
  quickAddDestination?: () => string;
  /** Saved Group by / Sort by choices per view. */
  prefs?: DisplayPrefs;
  onPrefsChange?: (prefs: DisplayPrefs) => void;
}

// A task's id is added here optimistically the moment it's checked off in the
// panel, before the file write + reparse round-trip lands a real `completedAt`.
// Once that real data arrives (or the task is unchecked / disappears), the id
// must be released — otherwise it stays flagged "completed today" forever,
// since it force-includes the task in completedTodayTasks regardless of date.
export function pruneCompletedToday(ids: Set<string>, tasks: Task[]): Set<string> {
  if (ids.size === 0) return ids;
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const next = new Set(ids);
  for (const id of ids) {
    const t = taskById.get(id);
    if (!t || !t.completed || t.completedAt !== undefined) {
      next.delete(id);
    }
  }
  return next.size === ids.size ? ids : next;
}

export function matchesSearch(task: Task, query: string): boolean {
  return matchesQuery(task, query);
}

// A subtask nested under a matching ancestor should stay visible even if it
// doesn't itself match — and a match buried in a subtask should surface its
// whole ancestor chain — so search matches against the whole subtree at once.
export function subtreeMatchesSearch(
  task: Task,
  query: string,
  childrenByParent: Map<string, Task[]>
): boolean {
  if (matchesSearch(task, query)) return true;
  const children = childrenByParent.get(task.id) ?? [];
  return children.some((c) => subtreeMatchesSearch(c, query, childrenByParent));
}

export function buildChildrenIndex(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.parentId === null) continue;
    const list = map.get(t.parentId);
    if (list) list.push(t);
    else map.set(t.parentId, [t]);
  }
  for (const list of map.values()) list.sort((a, b) => a.line - b.line);
  return map;
}

export function collectDescendants(taskId: string, childrenByParent: Map<string, Task[]>): Task[] {
  const direct = childrenByParent.get(taskId) ?? [];
  const all: Task[] = [];
  for (const child of direct) {
    all.push(child, ...collectDescendants(child.id, childrenByParent));
  }
  return all;
}

function isEffectivelyComplete(task: Task, justCompletedIds: Set<string>): boolean {
  return task.completed || justCompletedIds.has(task.id);
}

// Walks up from `task`'s parent, auto-completing any ancestor whose direct
// children are now all effectively complete (bidirectional rollup: finishing
// the last subtask finishes the parent, recursively up the chain). Stops at
// a recurring ancestor — a recurring task never reaches a checked state —
// or as soon as an ancestor still has an incomplete child.
export function computeRollupCompletions(
  task: Task,
  justCompletedIds: Set<string>,
  tasksById: Map<string, Task>,
  childrenByParent: Map<string, Task[]>
): string[] {
  const autoCompleted: string[] = [];
  const completed = new Set(justCompletedIds);
  let parentId = task.parentId;

  while (parentId !== null) {
    const parent = tasksById.get(parentId);
    if (!parent) break;
    if (parent.completed || completed.has(parent.id)) break;
    if (parent.repeat && parent.due) break;

    const siblings = childrenByParent.get(parent.id) ?? [];
    if (!siblings.every((s) => isEffectivelyComplete(s, completed))) break;

    completed.add(parent.id);
    autoCompleted.push(parent.id);
    parentId = parent.parentId;
  }

  return autoCompleted;
}

function isCompletedToday(date: Date | undefined): boolean {
  if (!date) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function useActivePath(app: App, enabled: boolean): string | null {
  // file-open (not active-leaf-change) so clicking the panel itself doesn't clear the note.
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    setPath(app.workspace.getActiveFile()?.path ?? null);
    const ref = app.workspace.on("file-open", (f) => setPath(f?.path ?? null));
    return () => app.workspace.offref(ref);
  }, [app, enabled]);
  return path;
}

function OverdueActions({ tasks }: { tasks: Task[] }) {
  const app = useApp();
  const [open, setOpen] = useState(false);

  function moveAll(word: string) {
    const date = resolveNaturalDate(word, new Date());
    if (!date) return;
    for (const t of tasks) {
      const file = app.vault.getAbstractFileByPath(t.filePath);
      if (file instanceof TFile) void scheduleTask(app.vault, file, t.line, date);
    }
    setOpen(false);
  }

  return (
    <div className="tasks-bulk">
      <button className="tasks-bulk__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Reschedule all overdue
      </button>
      {open &&
        ([["today", "Today"], ["tomorrow", "Tomorrow"], ["next week", "Next week"]] as const).map(([word, label]) => (
          <button key={word} className="tasks-bulk__choice" aria-label={`Move all overdue to ${word}`} onClick={() => moveAll(word)}>
            {label}
          </button>
        ))}
    </div>
  );
}

export function TaskPanel({ store, onRefresh, onQuickAdd, quickAddDestination, prefs: initialPrefs, onPrefsChange }: Props) {
  const app = useApp();
  const [tasks, setTasks] = useState<Task[]>(() => store.getAllTasks());
  const [mode, setMode] = useState<Mode>("today");
  const [scope, setScope] = useState<Scope>("vault");
  const [completedTodayIds, setCompletedTodayIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [prefs, setPrefs] = useState<DisplayPrefs>(initialPrefs ?? {});
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [triage, setTriage] = useState(false);
  // Ticked but not yet written: task id -> batch id (the task that was ticked).
  const [pending, setPending] = useState<Map<string, string>>(new Map());
  const [undo, setUndo] = useState<{ batch: string; text: string } | null>(null);
  const timers = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; commit: () => void }>());
  const activePath = useActivePath(app, scope === "note");

  useEffect(() => {
    return store.subscribe(() => {
      const newTasks = store.getAllTasks();
      setTasks(newTasks);
      setCompletedTodayIds((prev) => pruneCompletedToday(prev, newTasks));
    });
  }, [store]);

  // Closing the panel inside the Undo window must not lose the completion.
  useEffect(
    () => () => {
      for (const { timer, commit } of timers.current.values()) {
        clearTimeout(timer);
        commit();
      }
      timers.current.clear();
    },
    []
  );

  const childrenByParent = useMemo(() => buildChildrenIndex(tasks), [tasks]);
  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  // Date-based groupings are derived from the current time at render. Without vault
  // activity there's otherwise no re-render to pick up a day boundary being crossed.
  const [, forceRefresh] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => forceRefresh((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  async function advanceRecurring(task: Task, noticePrefix: string): Promise<void> {
    if (!task.repeat || !task.due) return;
    const file = app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;

    const nextDue = nextOccurrence(task.due, task.repeat, new Date());
    await advanceRecurringTask(app.vault, file, task.line, nextDue, task.hasTime);
    new Notice(`${noticePrefix} ${formatDue(nextDue, task.hasTime)}`);
  }

  async function handleSkip(task: Task): Promise<void> {
    await advanceRecurring(task, "Skipped to");
  }

  // Everything that finishes with `task`: its open subtasks (recurring ones never
  // reach a checked state) and any ancestor whose subtasks are now all done.
  function completionPlan(task: Task): { lines: number[]; ids: string[] } {
    const descendants = collectDescendants(task.id, childrenByParent).filter((d) => !d.completed && !(d.repeat && d.due));
    const justCompleted = new Set<string>([task.id, ...descendants.map((d) => d.id)]);
    const ancestors = computeRollupCompletions(task, justCompleted, tasksById, childrenByParent);
    return {
      ids: [...justCompleted, ...ancestors],
      lines: [task.line, ...descendants.map((d) => d.line), ...ancestors.map((id) => (tasksById.get(id) as Task).line)],
    };
  }

  function clearBatch(batch: string) {
    setPending((prev) => {
      const next = new Map(prev);
      for (const [id, b] of prev) if (b === batch) next.delete(id);
      return next;
    });
    setUndo((u) => (u?.batch === batch ? null : u));
  }

  async function commitCompletion(task: Task, batch: string): Promise<void> {
    timers.current.delete(batch);
    const file = app.vault.getAbstractFileByPath(task.filePath);
    const { lines, ids } = completionPlan(task);
    setCompletedTodayIds((prev) => new Set([...prev, ...ids]));
    clearBatch(batch);
    if (file instanceof TFile) await toggleTaskCascade(app.vault, file, lines, true);
  }

  function startCompletion(task: Task) {
    const batch = task.id;
    const { ids } = completionPlan(task);
    setPending((prev) => {
      const next = new Map(prev);
      for (const id of ids) next.set(id, batch);
      return next;
    });
    setUndo({ batch, text: task.text });
    const commit = () => void commitCompletion(task, batch);
    timers.current.set(batch, { timer: setTimeout(commit, COMPLETE_DELAY_MS), commit });
  }

  function cancelBatch(batch: string) {
    const entry = timers.current.get(batch);
    if (entry) clearTimeout(entry.timer);
    timers.current.delete(batch);
    clearBatch(batch);
  }

  async function handleToggle(task: Task): Promise<void> {
    const batch = pending.get(task.id);
    if (batch !== undefined) return cancelBatch(batch);

    const completing = !task.completed && !completedTodayIds.has(task.id) && !isCompletedToday(task.completedAt);

    // Recurring tasks roll forward in place instead of reaching a checked state.
    if (completing && task.repeat && task.due) {
      await advanceRecurring(task, "Advanced to");
      return;
    }
    if (completing) return startCompletion(task);

    const file = app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    setCompletedTodayIds((prev) => {
      const next = new Set(prev);
      next.delete(task.id);
      return next;
    });
    await toggleTask(app.vault, file, task.line, false);
  }

  const now = new Date();
  const q = query.trim();
  const searching = q.length > 0;
  const display: Display = (mode !== "history" && prefs[mode]) || defaultDisplay(mode);
  const flat = display.group === "none";

  const scopedTasks = useMemo(() => {
    if (scope === "vault") return tasks;
    const { inNote, backlinks } = splitByNote(tasks, activePath, app.metadataCache.resolvedLinks);
    return inNote.concat(backlinks);
  }, [tasks, scope, activePath, app]);

  const isOpen = (t: Task) => !t.completed && !completedTodayIds.has(t.id) && !isCompletedToday(t.completedAt);
  const topLevel = scopedTasks.filter((t) => t.parentId === null);
  const visibleTop = topLevel.filter((t) => subtreeMatchesSearch(t, query, childrenByParent));
  const openTop = visibleTop.filter(isOpen);
  const completedTodayTasks = visibleTop.filter((t) => isCompletedToday(t.completedAt) || completedTodayIds.has(t.id));
  const allCompletedTasks = visibleTop.filter((t) => t.completed && t.completedAt !== undefined);

  // A flat list shows subtasks as their own rows, classified by their parent's plan.
  const candidates = flat
    ? listWithInheritedPlan(scopedTasks).filter((t) => isOpen(t) && matchesSearch(t, query))
    : openTop;
  const hideNoteFor = scope === "note" ? activePath : null;
  const sections = mode === "history" ? [] : buildDisplay(mode, candidates, display, now, { hideNoteFor: hideNoteFor ?? undefined });

  const inboxTasks = buildView("inbox", topLevel.filter(isOpen), now)[0]?.tasks ?? [];

  let emptyMessage: string | null = null;
  if (mode === "history") {
    if (allCompletedTasks.length === 0) emptyMessage = searching ? `No tasks match "${q}".` : "Nothing completed yet. Finished tasks show up here.";
  } else if (scope === "note" && !activePath) {
    emptyMessage = "Open a note to see its tasks.";
  } else if (sections.length === 0) {
    emptyMessage = searching ? `No tasks match "${q}".` : EMPTY[mode];
  }

  function setDisplay(next: Display) {
    if (mode === "history") return;
    const merged = { ...prefs, [mode]: next };
    setPrefs(merged);
    onPrefsChange?.(merged);
  }

  function closeSearch() {
    setQuery("");
    setSearchOpen(false);
  }

  const noteName = activePath ? (activePath.split("/").pop() as string).replace(/\.md$/, "") : "the open note";
  const addTitle = `Add task to ${scope === "note" ? noteName : quickAddDestination?.() ?? "your inbox"}`;

  function go(next: Mode) {
    setMode(next);
    setTriage(false);
  }

  const ctx = useMemo(
    () => ({
      childrenByParent,
      tasksById,
      pendingIds: new Set(pending.keys()),
      showSource: display.group !== "note",
      hideNoteFor,
      onToggle: (t: Task) => void handleToggle(t),
      onSkip: (t: Task) => void handleSkip(t),
      onSearch: (q: string) => {
        setQuery(q);
        setSearchOpen(true);
      },
    }),
    // handlers close over current state; rebuild whenever the inputs they read change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [childrenByParent, tasksById, pending, completedTodayIds, display.group, hideNoteFor]
  );

  return (
    <PanelContext.Provider value={ctx}>
      <div className="tasks-panel">
        <div className="tasks-panel__header">
          <div className="tasks-panel__tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.view}
                role="tab"
                aria-selected={mode === t.view}
                title={t.label}
                className={`tasks-panel__tab${mode === t.view ? " tasks-panel__tab--active" : ""}`}
                onClick={() => go(t.view)}
              >
                <UiIcon name={t.icon} />
                <span className="tasks-panel__tab-label">{t.label}</span>
                {t.view === "inbox" && inboxTasks.length > 0 && <span className="tasks-panel__badge">{inboxTasks.length}</span>}
              </button>
            ))}
          </div>
          <select
            className="tasks-panel__tab-select dropdown"
            aria-label="View"
            value={mode}
            onChange={(e) => go(e.target.value as Mode)}
          >
            {TABS.map((t) => (
              <option key={t.view} value={t.view}>
                {t.label}
              </option>
            ))}
            <option value="history">History</option>
          </select>
        </div>
        <div className="tasks-panel__bar">
          <div className="tasks-panel__scope" role="group" aria-label="Scope">
            {(["vault", "note"] as const).map((s) => (
              <button
                key={s}
                className={`tasks-panel__scope-btn${scope === s ? " tasks-panel__scope-btn--active" : ""}`}
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
              >
                {s === "vault" ? "Vault" : "This note"}
              </button>
            ))}
          </div>
          <span className="tasks-panel__bar-spacer" />
          <button
            className="tasks-panel__icon-btn"
            aria-label="Search"
            title="Search"
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          >
            <UiIcon name="search" className="tasks-panel__btn-icon" />
          </button>
          <button
            className="tasks-panel__icon-btn"
            aria-label="Add task"
            title={addTitle}
            onClick={() => onQuickAdd?.(scope === "note" ? "current" : undefined)}
          >
            <UiIcon name="plus" className="tasks-panel__btn-icon" />
          </button>
          <button
            className="tasks-panel__icon-btn"
            aria-label="Display options"
            title="Display options"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((o) => !o)}
          >
            <UiIcon name="sliders-horizontal" className="tasks-panel__btn-icon" />
          </button>
        </div>
        {optionsOpen && (
          <div className="tasks-panel__options">
            {mode !== "history" && (
              <>
                <div className="tasks-panel__option-row">
                  <span>Group by</span>
                  <select
                    className="dropdown"
                    aria-label="Group by"
                    value={display.group}
                    onChange={(e) => setDisplay({ ...display, group: e.target.value as GroupBy })}
                  >
                    <option value="date">Date</option>
                    <option value="note">Note and heading</option>
                    <option value="folder">Folder</option>
                    <option value="tag">Tag</option>
                    <option value="none">Nothing (flat list)</option>
                  </select>
                </div>
                <div className="tasks-panel__option-row">
                  <span>Sort by</span>
                  <select
                    className="dropdown"
                    aria-label="Sort by"
                    value={display.sort}
                    onChange={(e) => setDisplay({ ...display, sort: e.target.value as SortBy })}
                  >
                    <option value="plan">Date</option>
                    <option value="priority">Priority</option>
                    <option value="note">Note order</option>
                  </select>
                </div>
              </>
            )}
            <button
              className="tasks-panel__option-btn"
              onClick={() => {
                go("history");
                setOptionsOpen(false);
              }}
            >
              History
            </button>
            <button
              className="tasks-panel__option-btn"
              onClick={() => {
                void onRefresh();
                setOptionsOpen(false);
              }}
            >
              Refresh
            </button>
          </div>
        )}
        {searchOpen && (
          <div className="tasks-panel__search">
            <input
              type="search"
              className="tasks-panel__search-input"
              placeholder="Search tasks..."
              title="Search text, notes and tags. Try tag:work, note:garden, due:today, status:waiting, priority:high"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && closeSearch()}
            />
          </div>
        )}
        <div className="tasks-panel__body">
          {mode === "inbox" && triage ? (
            <Triage tasks={inboxTasks} onExit={() => setTriage(false)} />
          ) : (
            <>
              {mode === "inbox" && inboxTasks.length > 0 && (
                <button className="tasks-panel__triage-start" aria-label="Triage inbox" onClick={() => setTriage(true)}>
                  Triage inbox
                </button>
              )}
              {emptyMessage && <div className="tasks-empty">{emptyMessage}</div>}
              {mode === "history" && !emptyMessage && <HistoryView completedTasks={allCompletedTasks} />}
              {sections.map((s) => (
                <Section
                  key={s.key}
                  label={s.label}
                  tasks={s.tasks}
                  defaultOpen={true}
                  urgent={s.urgent}
                  flat={flat}
                  actions={s.key === "overdue" ? <OverdueActions tasks={s.tasks} /> : undefined}
                />
              ))}
              {mode !== "history" && completedTodayTasks.length > 0 && (
                // Finished tasks come from all notes, so their rows keep their source.
                <PanelContext.Provider value={{ ...ctx, showSource: true }}>
                  <Section label="Completed today" tasks={completedTodayTasks} defaultOpen={false} completed={true} />
                </PanelContext.Provider>
              )}
            </>
          )}
        </div>
        {undo && (
          <div className="tasks-undo" role="status">
            <span className="tasks-undo__text">Completed “{undo.text}”</span>
            <button className="tasks-undo__btn" onClick={() => cancelBatch(undo.batch)}>
              Undo
            </button>
          </div>
        )}
      </div>
    </PanelContext.Provider>
  );
}
