import type { DisplayPrefs } from "./components/TaskPanel";

export interface PluginSettings {
  notifyThresholdMinutes: number;
  ignorePatterns: string[];
  quickAddInboxPath: string;
  /** Where quick add (and the + button) puts new tasks. */
  quickAddTarget: "inbox" | "current";
  panelSide: "left" | "right";
  /** YAML file listing calendar events; tasks that reference one show the meeting. Empty = off. */
  eventsFile: string;
  /** Group by / Sort by choices, remembered per view. */
  viewPrefs: DisplayPrefs;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  notifyThresholdMinutes: 15,
  ignorePatterns: [],
  quickAddInboxPath: "",
  quickAddTarget: "inbox",
  panelSide: "right",
  eventsFile: "Calendar/events.yaml",
  viewPrefs: {},
};
