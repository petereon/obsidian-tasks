import React, { useState } from "react";
import type { Task } from "../types";
import { TaskItem } from "./TaskItem";
import { usePanel } from "./PanelContext";

interface Props {
  task: Task;
  depth: number;
  completed: boolean;
  /** List the task on its own (no nested subtasks), with its parent as context. */
  flat?: boolean;
}

// A task row plus its subtasks. Completed subtasks stay hidden behind a toggle so a
// parent only shows what is left to do; the progress badge collapses the lot.
export function TaskTree({ task, depth, completed, flat = false }: Props) {
  const { childrenByParent, tasksById } = usePanel();
  const [expanded, setExpanded] = useState(true);
  const [showDone, setShowDone] = useState(false);

  const children = flat ? [] : childrenByParent.get(task.id) ?? [];
  const open = children.filter((c) => !c.completed);
  const done = children.filter((c) => c.completed);
  const parentText = flat && task.parentId ? tasksById.get(task.parentId)?.text : undefined;
  const progress =
    children.length > 0
      ? { done: done.length, total: children.length, expanded, onToggle: () => setExpanded((e) => !e) }
      : undefined;

  const child = (c: Task) => <TaskTree key={c.id} task={c} depth={depth + 1} completed={c.completed} />;

  return (
    <>
      <TaskItem task={task} completed={completed} indent={depth} parentText={parentText} progress={progress} />
      {expanded && open.map(child)}
      {expanded && done.length > 0 && (
        <div className="tasks-item__done-row" style={{ "--tasks-indent": `${(depth + 1) * 18}px` } as React.CSSProperties}>
          <button className="tasks-item__done-toggle" aria-expanded={showDone} onClick={() => setShowDone((s) => !s)}>
            <span className="tasks-item__chevron" aria-hidden="true">▸</span>
            {showDone ? "Hide completed" : `Show ${done.length} completed`}
          </button>
        </div>
      )}
      {expanded && showDone && done.map(child)}
    </>
  );
}
