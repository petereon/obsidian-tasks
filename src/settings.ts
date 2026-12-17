import type { DisplayPrefs } from "./components/TaskPanel";

export interface PluginSettings {
  notifyThresholdMinutes: number;
  ignorePatterns: string[];
  quickAddInboxPath: string;
  /** Where quick add (and the + button) puts new tasks. */
  quickAddTarget: "inbox" | "current";
  panelSide: "left" | "right";
  /** Group by / Sort by choices, remembered per view. */
  viewPrefs: DisplayPrefs;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  notifyThresholdMinutes: 15,
  ignorePatterns: [],
  quickAddInboxPath: "",
  quickAddTarget: "inbox",
  panelSide: "right",
  viewPrefs: {},
};
