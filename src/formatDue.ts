import { viewHourCycle, viewLocale } from "./locale";

export function formatDue(
  due: Date | null,
  hasTime: boolean,
  now: Date = new Date(),
  locale: string | undefined = viewLocale
): string {
  if (!due) return "";

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueStart = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffMs = dueStart.getTime() - todayStart.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const timeSuffix = hasTime
    ? ` ${new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: viewHourCycle } as Intl.DateTimeFormatOptions).format(due)}`
    : "";

  if (diffDays === 0) return `today${timeSuffix}`;
  if (diffDays === -1) return `yesterday${timeSuffix}`;
  if (diffDays < -1) return `${Math.abs(diffDays)} days ago`;
  if (diffDays === 1) return `tomorrow${timeSuffix}`;

  return `${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(due)}${timeSuffix}`;
}

/** "today" / "yesterday" / "N days ago" up to a week, then a plain local date (no time), then years. */
export function formatDone(done: Date, now: Date = new Date()): string {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(done)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days <= 7) return `${days} days ago`;
  const years = Math.floor(days / 365);
  if (years === 1) return "a year ago";
  if (years > 1) return `${years} years ago`;
  return done.toLocaleDateString(viewLocale, {
    day: "numeric",
    month: "short",
    ...(done.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}
