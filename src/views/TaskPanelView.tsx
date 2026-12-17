import { ItemView, WorkspaceLeaf } from "obsidian";
import { StrictMode } from "react";
import { Root, createRoot } from "react-dom/client";
import type { TaskStore } from "../TaskStore";
import { TaskPanel, type DisplayPrefs } from "../components/TaskPanel";
import { AppContext } from "../components/AppContext";

export interface PanelExtras {
  onQuickAdd: (target?: "current") => void;
  getQuickAddDestination: () => string;
  getPrefs: () => DisplayPrefs;
  onPrefsChange: (prefs: DisplayPrefs) => void;
}

export const TASK_PANEL_VIEW_TYPE = "obsidian-tasks-panel";

export class TaskPanelView extends ItemView {
  private root: Root | null = null;
  private store: TaskStore;
  private onRefresh: () => Promise<void>;
  private extras: PanelExtras;

  constructor(leaf: WorkspaceLeaf, store: TaskStore, onRefresh: () => Promise<void>, extras: PanelExtras) {
    super(leaf);
    this.store = store;
    this.onRefresh = onRefresh;
    this.extras = extras;
  }

  getViewType(): string {
    return TASK_PANEL_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Tasks";
  }

  getIcon(): string {
    return "check-square";
  }

  async onOpen(): Promise<void> {
    this.root = createRoot(this.contentEl);
    this.root.render(
      <StrictMode>
        <AppContext.Provider value={this.app}>
          <TaskPanel
            store={this.store}
            onRefresh={this.onRefresh}
            onQuickAdd={this.extras.onQuickAdd}
            quickAddDestination={this.extras.getQuickAddDestination}
            prefs={this.extras.getPrefs()}
            onPrefsChange={this.extras.onPrefsChange}
          />
        </AppContext.Provider>
      </StrictMode>
    );
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }
}
