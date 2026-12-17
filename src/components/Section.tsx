import React, { useState } from "react";
import type { Task } from "../types";
import { TaskTree } from "./TaskTree";

export interface SectionProps {
  label: string;
  tasks: Task[];
  defaultOpen: boolean;
  completed?: boolean;
  /** Tint the count red (Overdue). */
  urgent?: boolean;
  /** List tasks one per row, subtasks included, instead of nesting them. */
  flat?: boolean;
  /** Shown under the header while the section is open. */
  actions?: React.ReactNode;
}

export function Section({ label, tasks, defaultOpen, completed = false, urgent = false, flat = false, actions }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const rows = tasks.map((task) => <TaskTree key={task.id} task={task} depth={0} completed={completed} flat={flat} />);

  // An unlabelled section is just a list (used when nothing is grouped).
  if (!label) return <div className="tasks-section tasks-section--open"><div className="tasks-section__body">{rows}</div></div>;

  return (
    <div className={`tasks-section${open ? " tasks-section--open" : ""}${urgent ? " tasks-section--urgent" : ""}`}>
      <button className="tasks-section__header" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="tasks-section__arrow" aria-hidden="true">▶</span>
        <span className="tasks-section__label">{label}</span>
        <span className="tasks-section__count">{tasks.length}</span>
      </button>
      <div className="tasks-section__collapse" inert={!open}>
        <div className="tasks-section__body">
          {actions}
          {rows}
        </div>
      </div>
    </div>
  );
}
