import React, { useState } from "react";
import type { Task } from "../types";
import { priorityRank } from "../sortTasks";
import { TaskTree } from "./TaskTree";

interface Props {
  activeTasks: Task[];
  completedTodayTasks: Task[];
  childrenByParent: Map<string, Task[]>;
  onToggle: (task: Task) => void;
  onSkip: (task: Task) => void;
}

export interface SectionProps {
  label: string;
  tasks: Task[];
  defaultOpen: boolean;
  completed?: boolean;
  /** Tint the count red (Overdue). */
  urgent?: boolean;
  childrenByParent: Map<string, Task[]>;
  onToggle: (task: Task) => void;
  onSkip?: (task: Task) => void;
}

export function Section({
  label,
  tasks,
  defaultOpen,
  completed = false,
  urgent = false,
  childrenByParent,
  onToggle,
  onSkip,
}: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`tasks-section${open ? " tasks-section--open" : ""}${urgent ? " tasks-section--urgent" : ""}`}>
      <button
        className="tasks-section__header"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="tasks-section__arrow">▶</span>
        <span className="tasks-section__label">{label}</span>
        <span className="tasks-section__count">{tasks.length}</span>
      </button>
      <div className="tasks-section__collapse" inert={!open}>
        <div className="tasks-section__body">
          {tasks.map((task) => (
            <TaskTree
              key={task.id}
              task={task}
              depth={0}
              completed={completed}
              childrenByParent={childrenByParent}
              onToggle={onToggle}
              onSkip={onSkip}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function bucketize(tasks: Task[], now: Date): {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
  noDate: Task[];
} {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowStart = new Date(todayStart.getTime() + 86400000);

  const overdue: Task[] = [];
  const today: Task[] = [];
  const upcoming: Task[] = [];
  const noDate: Task[] = [];

  for (const task of tasks) {
    if (!task.due) {
      noDate.push(task);
    } else if (task.due < todayStart) {
      overdue.push(task);
    } else if (task.due < tomorrowStart) {
      today.push(task);
    } else {
      upcoming.push(task);
    }
  }

  // Due time first; ties (e.g. same-day date-only tasks) go to higher priority.
  const byDue = (a: Task, b: Task) =>
    (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0) || priorityRank(b.priority) - priorityRank(a.priority);
  overdue.sort(byDue);
  today.sort(byDue);
  upcoming.sort(byDue);
  noDate.sort(byDue);

  return { overdue, today, upcoming, noDate };
}

export function GroupedView({ activeTasks, completedTodayTasks, childrenByParent, onToggle, onSkip }: Props) {
  const { overdue, today, upcoming, noDate } = bucketize(activeTasks, new Date());

  return (
    <div className="tasks-grouped">
      {overdue.length > 0 && (
        <Section
          label="OVERDUE"
          tasks={overdue}
          defaultOpen={true}
          urgent
          childrenByParent={childrenByParent}
          onToggle={onToggle}
          onSkip={onSkip}
        />
      )}
      {today.length > 0 && (
        <Section
          label="TODAY"
          tasks={today}
          defaultOpen={true}
          childrenByParent={childrenByParent}
          onToggle={onToggle}
          onSkip={onSkip}
        />
      )}
      {upcoming.length > 0 && (
        <Section
          label="UPCOMING"
          tasks={upcoming}
          defaultOpen={true}
          childrenByParent={childrenByParent}
          onToggle={onToggle}
          onSkip={onSkip}
        />
      )}
      {noDate.length > 0 && (
        <Section
          label="NO DATE"
          tasks={noDate}
          defaultOpen={true}
          childrenByParent={childrenByParent}
          onToggle={onToggle}
          onSkip={onSkip}
        />
      )}
      {completedTodayTasks.length > 0 && (
        <Section
          label="COMPLETED TODAY"
          tasks={completedTodayTasks}
          defaultOpen={true}
          completed={true}
          childrenByParent={childrenByParent}
          onToggle={onToggle}
        />
      )}
    </div>
  );
}
