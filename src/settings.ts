export interface PluginSettings {
  notifyThresholdMinutes: number;
  ignorePatterns: string[];
  quickAddInboxPath: string;
  panelSide: "left" | "right";
}

export const DEFAULT_SETTINGS: PluginSettings = {
  notifyThresholdMinutes: 15,
  ignorePatterns: [],
  quickAddInboxPath: "",
  panelSide: "right",
};
