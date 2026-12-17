export const SCHEDULED_REGEX = /\[scheduled::\s*(\d{4}-\d{2}-\d{2})\s*\]/;
export const SCHEDULED_REGEX_GLOBAL = /\s*\[scheduled::\s*\d{4}-\d{2}-\d{2}\s*\]/g;
export const ANYTIME_REGEX = /\[anytime::\s*(?:true)?\s*\]/;
export const ANYTIME_REGEX_GLOBAL = /\s*\[anytime::\s*(?:true)?\s*\]/g;

export function parseScheduled(text: string): Date | null {
  const match = text.match(SCHEDULED_REGEX);
  if (!match) return null;
  const [y, m, d] = match[1].split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatScheduledAnnotation(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `[scheduled:: ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}]`;
}

export const ANYTIME_ANNOTATION = "[anytime::]";
