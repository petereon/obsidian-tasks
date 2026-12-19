import React from "react";
import { Menu, TFile } from "obsidian";
import type { Task } from "../types";
import { formatDone, formatDue } from "../formatDue";
import { resolveNaturalDate } from "../naturalDate";
import { sourceTrail } from "../sourceTrail";
import { moveDue, setAnytime, setPriority, setStatus, setDueDate } from "../TaskToggler";
import { DueDateModal } from "../modals/DueDateModal";
import { useApp } from "./AppContext";
import { InlineText } from "./InlineText";
import { usePanel } from "./PanelContext";

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block", flexShrink: 0 }}
    >
      {children}
    </svg>
  );
}

const SkipIcon = () => (
  <Icon>
    <polygon points="5 4 15 12 5 20 5 4" />
    <line x1="19" y1="5" x2="19" y2="19" />
  </Icon>
);

const RepeatIcon = () => (
  <Icon>
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </Icon>
);

interface Props {
  task: Task;
  completed?: boolean;
  /** Nesting depth for a subtask; 0 for a top-level task. */
  indent?: number;
  /** Set when a subtask is listed on its own, so it keeps its context. */
  parentText?: string;
  /** Subtask progress shown on a parent; the badge toggles its subtasks. */
  progress?: { done: number; total: number; expanded: boolean; onToggle: () => void };
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function TaskItem({ task, completed = false, indent = 0, parentText, progress }: Props) {
  const app = useApp();
  const { onToggle, onSkip, pendingIds, showSource, hideNoteFor } = usePanel();
  const checked = completed || pendingIds.has(task.id);

  const fileOf = () => {
    const f = app.vault.getAbstractFileByPath(task.filePath);
    return f instanceof TFile ? f : null;
  };

  function openFile(e: React.SyntheticEvent) {
    e.preventDefault();
    const file = fileOf();
    if (!file) return;
    void app.workspace.getLeaf(false).openFile(file, { eState: { line: task.line } });
  }

  function previewSource(e: React.MouseEvent) {
    app.workspace.trigger("hover-link", {
      event: e.nativeEvent,
      source: "tasks-panel",
      hoverParent: { hoverPopover: null },
      targetEl: e.currentTarget,
      linktext: task.filePath,
      sourcePath: task.filePath,
    });
  }

  function openDueDateEditor(e?: React.SyntheticEvent) {
    e?.preventDefault();
    const file = fileOf();
    if (!file) return;
    new DueDateModal(app, task.due, task.hasTime, (date, hasTime) => {
      void setDueDate(app.vault, file, task.line, date, hasTime);
    }).open();
  }

  function dueOn(word: string) {
    const file = fileOf();
    const date = resolveNaturalDate(word, new Date());
    if (file && date) void moveDue(app.vault, file, task.line, date);
  }

  function openMenu(e: React.MouseEvent) {
    const file = fileOf();
    if (!file) return;
    const menu = new Menu();
    const item = (title: string, icon: string, run: () => void) =>
      menu.addItem((i) => i.setTitle(title).setIcon(icon).onClick(run));
    item("Due next week", "calendar-clock", () => dueOn("next week"));
    item("Set due date…", "calendar", () => openDueDateEditor());
    menu.addSeparator();
    item("Priority: high", "flag", () => void setPriority(app.vault, file, task.line, "high"));
    item("Priority: medium", "flag", () => void setPriority(app.vault, file, task.line, "medium"));
    item("Priority: low", "flag", () => void setPriority(app.vault, file, task.line, "low"));
    item("Clear priority", "x", () => void setPriority(app.vault, file, task.line, null));
    menu.addSeparator();
    if (task.status !== "in-progress") item("Mark in progress", "play", () => void setStatus(app.vault, file, task.line, "in-progress"));
    if (task.status !== "waiting") item("Mark waiting", "clock", () => void setStatus(app.vault, file, task.line, "waiting"));
    if (task.status !== "open") item("Mark open", "circle", () => void setStatus(app.vault, file, task.line, "open"));
    item("Cancel task", "ban", () => void setStatus(app.vault, file, task.line, "cancelled"));
    item(task.anytime ? "Remove from Anytime" : "Move to Anytime", "infinity", () => void setAnytime(app.vault, file, task.line, !task.anytime));
    menu.addSeparator();
    item("Open note at this line", "file-text", () => openFile(e));
    menu.showAtMouseEvent(e.nativeEvent);
  }

  const today = startOfDay(new Date());
  const overdue = !checked && task.due !== null && startOfDay(task.due) < today;
  const dueLabel = formatDue(task.due, task.hasTime);
  const doneLabel = task.completedAt ? `done ${formatDone(task.completedAt)}` : null;

  const trail = sourceTrail(task, parentText, { hideNote: task.filePath === hideNoteFor });
  const showTrail = indent === 0 && showSource && trail.length > 0;
  const style = indent > 0 ? ({ "--tasks-indent": `${indent * 18}px` } as React.CSSProperties) : undefined;
  const classes = [
    "tasks-item",
    checked ? "tasks-item--completed" : "",
    task.priority && !checked ? `tasks-item--${task.priority}` : "",
    task.status === "waiting" ? "tasks-item--waiting" : "",
    indent > 0 ? "tasks-item--child" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} style={style} title={task.priority ? `Priority: ${task.priority}` : undefined}>
      <input
        type="checkbox"
        className="tasks-item__checkbox"
        aria-label={`Complete: ${task.text}`}
        checked={checked}
        onChange={() => onToggle(task)}
      />
      <div className="tasks-item__main">
        <div className="tasks-item__title">
          <span className="tasks-item__text" onClick={openFile} role="button" tabIndex={0}>
            <InlineText text={task.text} />
          </span>
        </div>
        {(showTrail || progress) && (
          <div className="tasks-item__context">
            {showTrail && (
              <span className="tasks-item__source" onClick={openFile} onMouseOver={previewSource} role="button" tabIndex={0} title={task.filePath}>
                {trail.join(" › ")}
              </span>
            )}
            {showTrail && progress && <span aria-hidden="true">·</span>}
            {progress && (
              <button
                className="tasks-item__progress"
                aria-expanded={progress.expanded}
                aria-label={`Subtasks: ${progress.done} of ${progress.total} done`}
                onClick={progress.onToggle}
              >
                {progress.done}/{progress.total} done
              </button>
            )}
          </div>
        )}
        <div className="tasks-item__meta">
          {task.status === "waiting" && <span className="tasks-chip tasks-chip--status">Waiting</span>}
          {task.status === "in-progress" && <span className="tasks-chip tasks-chip--status">In progress</span>}
          {task.repeat && (
            <span className="tasks-item__repeat" title="Recurring task">
              <RepeatIcon />
            </span>
          )}
          {task.meeting && (
            <span className="tasks-chip tasks-chip--meeting" title={`Meeting: ${task.meeting.title}`}>
              {task.meeting.title}
              {/* the due label already shows the time when the deadline is the meeting's */}
              {!task.dueFromEvent && ` · ${formatDue(task.meeting.start, task.meeting.hasTime)}`}
            </span>
          )}
          {doneLabel && <span className="tasks-item__done">{doneLabel}</span>}
          {!doneLabel && dueLabel && (
            <span
              className={`tasks-item__due${overdue ? " tasks-item__due--overdue" : ""}`}
              onClick={openDueDateEditor}
              role="button"
              tabIndex={0}
              title={task.dueFromEvent ? "From the meeting. Click to set your own due date" : "Edit due date"}
            >
              {dueLabel}
            </span>
          )}
        </div>
      </div>
      {!checked && (
        <span className="tasks-item__actions">
          {task.repeat && task.due && (
            <button className="tasks-item__action" aria-label="Skip to next occurrence" title="Skip to next occurrence" onClick={() => onSkip(task)}>
              <SkipIcon />
            </button>
          )}
          <button className="tasks-item__action" aria-label="Due today" onClick={() => dueOn("today")}>
            Today
          </button>
          <button className="tasks-item__action" aria-label="Due tomorrow" onClick={() => dueOn("tomorrow")}>
            Tomorrow
          </button>
          <button className="tasks-item__action" aria-label="More actions" onClick={openMenu}>
            ⋯
          </button>
        </span>
      )}
    </div>
  );
}
