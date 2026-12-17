export type Priority = "high" | "medium" | "low";

export const PRIORITY_REGEX = /\[priority::\s*(high|medium|low)\s*\]/;
export const PRIORITY_REGEX_GLOBAL = /\s*\[priority::\s*(high|medium|low)\s*\]/g;

export function parsePriority(text: string): Priority | null {
  const match = text.match(PRIORITY_REGEX);
  if (!match) return null;
  return match[1] as Priority;
}

export function formatPriorityAnnotation(priority: Priority): string {
  return `[priority:: ${priority}]`;
}

const RANK: Record<Priority, number> = { high: 3, medium: 2, low: 1 };

/** Higher is more important; no priority ranks below low. */
export function priorityRank(priority: Priority | null): number {
  return priority ? RANK[priority] : 0;
}
