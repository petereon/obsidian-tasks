export function formatDue(
  due: Date | null,
  hasTime: boolean,
  now: Date = new Date()
): string {
  if (!due) return "";

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueStart = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffMs = dueStart.getTime() - todayStart.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const timeSuffix = hasTime
    ? ` ${String(due.getHours()).padStart(2, "0")}:${String(due.getMinutes()).padStart(2, "0")}`
    : "";

  if (diffDays === 0) return `today${timeSuffix}`;
  if (diffDays === -1) return `yesterday${timeSuffix}`;
  if (diffDays < -1) return `${Math.abs(diffDays)} days ago`;
  if (diffDays === 1) return `tomorrow${timeSuffix}`;

  const month = due.toLocaleString("en-US", { month: "short" });
  return `${month} ${due.getDate()}${timeSuffix}`;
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
  return done.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(done.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}
