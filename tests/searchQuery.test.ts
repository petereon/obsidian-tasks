import { matchesQuery } from "../src/searchQuery";
import type { Task } from "../src/types";

const now = new Date(2026, 2, 10, 12, 0);
const day = (d: number) => new Date(2026, 2, d);

function task(o: Partial<Task> = {}): Task {
  return {
    id: "a.md::1",
    text: "Poslať Korčákovi predstavu",
    due: null,
    hasTime: false,
    completed: false,
    status: "open",
    scheduled: null,
    anytime: false,
    filePath: "Zahrada/Vranovice.md",
    fileName: "Vranovice",
    line: 1,
    repeat: null,
    parentId: null,
    priority: null,
    tags: ["garden"],
    project: null,
    heading: "TODO",
    ...o,
  };
}

const hit = (q: string, o: Partial<Task> = {}) => matchesQuery(task(o), q, now);

describe("matchesQuery", () => {
  it("matches everything for an empty query", () => {
    expect(hit("")).toBe(true);
    expect(hit("   ")).toBe(true);
  });

  it("searches title, note name, heading and tags, case-insensitively", () => {
    expect(hit("korčák")).toBe(true);
    expect(hit("VRANOVICE")).toBe(true);
    expect(hit("todo")).toBe(true);
    expect(hit("garden")).toBe(true);
    expect(hit("nothing like this")).toBe(false);
  });

  it("needs every term to match", () => {
    expect(hit("korčák garden")).toBe(true);
    expect(hit("korčák missing")).toBe(false);
  });

  it("supports quoted phrases", () => {
    expect(hit('"Korčákovi predstavu"')).toBe(true);
    expect(hit('"predstavu Korčákovi"')).toBe(false);
  });

  it("tag: matches a tag, with or without #", () => {
    expect(hit("tag:garden")).toBe(true);
    expect(hit("tag:#garden")).toBe(true);
    expect(hit("tag:work")).toBe(false);
  });

  it("note: matches the note name or its path", () => {
    expect(hit("note:vranovice")).toBe(true);
    expect(hit("note:zahrada")).toBe(true);
    expect(hit("note:inbox")).toBe(false);
  });

  it("due: understands today, tomorrow, overdue and none", () => {
    expect(hit("due:today", { due: day(10) })).toBe(true);
    expect(hit("due:today", { due: day(11) })).toBe(false);
    expect(hit("due:tomorrow", { due: day(11) })).toBe(true);
    expect(hit("due:overdue", { due: day(9) })).toBe(true);
    expect(hit("due:overdue", { due: day(10) })).toBe(false);
    expect(hit("due:none")).toBe(true);
    expect(hit("due:none", { due: day(10) })).toBe(false);
  });

  it("status: and priority: match exactly", () => {
    expect(hit("status:waiting", { status: "waiting" })).toBe(true);
    expect(hit("status:waiting")).toBe(false);
    expect(hit("priority:high", { priority: "high" })).toBe(true);
    expect(hit("priority:high", { priority: "low" })).toBe(false);
  });

  it("treats an unknown operator as plain text", () => {
    expect(hit("foo:bar")).toBe(false);
    expect(hit("foo:bar", { text: "see foo:bar" })).toBe(true);
  });

  it("combines operators with plain terms", () => {
    expect(hit("tag:garden korčák")).toBe(true);
    expect(hit("tag:garden missing")).toBe(false);
  });
});
