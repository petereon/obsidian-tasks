import { createContext, useContext } from "react";
import type { Task } from "../types";

export interface PanelContextValue {
  childrenByParent: Map<string, Task[]>;
  tasksById: Map<string, Task>;
  /** Ticked in the panel but not yet written to the file (the Undo window). */
  pendingIds: Set<string>;
  /** Rows repeat their note and heading unless a group header already says it. */
  showSource: boolean;
  /** Path of the note a This note list is scoped to; its rows skip the note name. */
  hideNoteFor: string | null;
  onToggle: (task: Task) => void;
  onSkip: (task: Task) => void;
  /** Fill the search box, e.g. when a tag chip is clicked. */
  onSearch: (query: string) => void;
}

export const PanelContext = createContext<PanelContextValue | null>(null);

export function usePanel(): PanelContextValue {
  const ctx = useContext(PanelContext);
  if (!ctx) throw new Error("usePanel must be used inside TaskPanel");
  return ctx;
}
