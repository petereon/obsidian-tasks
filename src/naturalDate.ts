import { formatScheduledAnnotation } from "./scheduled";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function resolveNaturalDate(word: string, now: Date): Date | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const plus = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
  if (word === "today") return today;
  if (word === "tomorrow") return plus(1);
  if (word === "next week") return plus(((8 - today.getDay()) % 7) || 7); // coming Monday
  const wd = WEEKDAYS.indexOf(word);
  return wd < 0 ? null : plus(((wd - today.getDay() + 6) % 7) + 1); // 1..7 days ahead
}

const KEYWORD = "today|tomorrow|next week|" + WEEKDAYS.join("|");
const LEADING = new RegExp(`^(${KEYWORD})\\s+(.+)$`, "i");
const TRAILING = new RegExp(`^(.+?)\\s+(${KEYWORD})$`, "i");

// "Call dentist tomorrow" -> "Call dentist [scheduled:: 2026-03-11]". Only a keyword at
// the very start or end counts, and nothing changes if a date is already written.
export function applyNaturalDate(text: string, now: Date = new Date()): string {
  if (/\[(?:due|scheduled)::/.test(text)) return text;
  const trimmed = text.trim();
  const m = trimmed.match(TRAILING) ?? trimmed.match(LEADING);
  if (!m) return text;
  const [rest, word] = TRAILING.test(trimmed) ? [m[1], m[2]] : [m[2], m[1]];
  const date = resolveNaturalDate(word.toLowerCase(), now);
  return date ? `${rest.trim()} ${formatScheduledAnnotation(date)}` : text;
}
