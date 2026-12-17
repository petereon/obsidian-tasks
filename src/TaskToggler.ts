import type { TFile, Vault } from "obsidian";
import { DUE_REGEX, DUE_REGEX_GLOBAL, formatDueAnnotation, parseDue } from "./dueDate";
import { formatPriorityAnnotation, PRIORITY_REGEX_GLOBAL, type Priority } from "./priority";
import { ANYTIME_ANNOTATION, ANYTIME_REGEX_GLOBAL, formatScheduledAnnotation, SCHEDULED_REGEX_GLOBAL } from "./scheduled";
import { STATUS_CHAR, type TaskStatus } from "./status";

const DONE_ANNOTATION_REGEX = /\s*\[done::\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\]/g;

function nowAnnotation(): string {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  return ` [done:: ${y}-${mo}-${d} ${h}:${mi}]`;
}

export async function toggleTask(
  vault: Vault,
  file: TFile,
  line: number,
  completed: boolean
): Promise<void> {
  await vault.process(file, (content) => {
    const lines = content.split("\n");
    const target = lines[line];
    if (target === undefined) return content;

    // Flip the checkbox character
    let updated = target.replace(
      /^(\s*- \[)[^\]](\].*)$/,
      (_, pre: string, post: string) => `${pre}${completed ? "x" : " "}${post}`
    );

    // Strip any existing done annotation (handles re-checks cleanly)
    updated = updated.replace(DONE_ANNOTATION_REGEX, "");

    // Append fresh annotation when completing
    if (completed) {
      updated = updated.replace(/\s+$/, "") + nowAnnotation();
    }

    lines[line] = updated;
    return lines.join("\n");
  });
}

export async function toggleTaskCascade(
  vault: Vault,
  file: TFile,
  lines: number[],
  completed: boolean
): Promise<void> {
  await vault.process(file, (content) => {
    const arr = content.split("\n");

    for (const lineNo of lines) {
      const target = arr[lineNo];
      if (target === undefined) continue;

      let updated = target.replace(
        /^(\s*- \[)[^\]](\].*)$/,
        (_, pre: string, post: string) => `${pre}${completed ? "x" : " "}${post}`
      );
      updated = updated.replace(DONE_ANNOTATION_REGEX, "");
      if (completed) {
        updated = updated.replace(/\s+$/, "") + nowAnnotation();
      }
      arr[lineNo] = updated;
    }

    return arr.join("\n");
  });
}

export async function advanceRecurringTask(
  vault: Vault,
  file: TFile,
  line: number,
  nextDue: Date,
  hasTime: boolean
): Promise<void> {
  await vault.process(file, (content) => {
    const lines = content.split("\n");
    const target = lines[line];
    if (target === undefined) return content;

    // Force the checkbox to unchecked, regardless of current state.
    let updated = target.replace(/^(\s*- \[)[^\]](\].*)$/, (_, pre: string, post: string) => `${pre} ${post}`);

    // Rewrite the due annotation to the next occurrence; leave repeat/done alone.
    updated = updated.replace(DUE_REGEX, formatDueAnnotation(nextDue, hasTime));

    lines[line] = updated;
    return lines.join("\n");
  });
}

export async function setDueDate(
  vault: Vault,
  file: TFile,
  line: number,
  date: Date | null,
  hasTime: boolean
): Promise<void> {
  await vault.process(file, (content) => {
    const lines = content.split("\n");
    const target = lines[line];
    if (target === undefined) return content;

    let updated = target.replace(DUE_REGEX_GLOBAL, "").replace(/\s+$/, "");
    if (date !== null) {
      updated = `${updated} ${formatDueAnnotation(date, hasTime)}`;
    }

    lines[line] = updated;
    return lines.join("\n");
  });
}

async function editLine(vault: Vault, file: TFile, line: number, fn: (text: string) => string): Promise<void> {
  await vault.process(file, (content) => {
    const lines = content.split("\n");
    const target = lines[line];
    if (target === undefined) return content;
    lines[line] = fn(target);
    return lines.join("\n");
  });
}

const trimEnd = (s: string) => s.replace(/\s+$/, "");

export async function setStatus(vault: Vault, file: TFile, line: number, status: TaskStatus): Promise<void> {
  await editLine(vault, file, line, (text) =>
    text
      .replace(/^(\s*- \[)[^\]](\].*)$/, (_, pre: string, post: string) => `${pre}${STATUS_CHAR[status]}${post}`)
      .replace(DONE_ANNOTATION_REGEX, "")
  );
}

export async function setAnytime(vault: Vault, file: TFile, line: number, on: boolean): Promise<void> {
  await editLine(vault, file, line, (text) => {
    const base = trimEnd(text.replace(ANYTIME_REGEX_GLOBAL, ""));
    return on ? `${base} ${ANYTIME_ANNOTATION}` : base;
  });
}

export async function setPriority(vault: Vault, file: TFile, line: number, priority: Priority | null): Promise<void> {
  await editLine(vault, file, line, (text) => {
    const base = trimEnd(text.replace(PRIORITY_REGEX_GLOBAL, ""));
    return priority ? `${base} ${formatPriorityAnnotation(priority)}` : base;
  });
}

// Plan a task for `day`. A deadline earlier than that day would contradict the
// plan, so it moves to `day` (keeping its time of day); a later one stays.
export async function scheduleTask(vault: Vault, file: TFile, line: number, day: Date): Promise<void> {
  await editLine(vault, file, line, (text) => {
    const { due, hasTime } = parseDue(text);
    let updated = trimEnd(text.replace(SCHEDULED_REGEX_GLOBAL, "").replace(ANYTIME_REGEX_GLOBAL, ""));
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    if (due && new Date(due.getFullYear(), due.getMonth(), due.getDate()) < dayStart) {
      const moved = new Date(dayStart);
      if (hasTime) moved.setHours(due.getHours(), due.getMinutes());
      updated = updated.replace(DUE_REGEX, formatDueAnnotation(moved, hasTime));
    }
    return `${updated} ${formatScheduledAnnotation(day)}`;
  });
}
