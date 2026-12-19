import { formatDone, formatDue } from "../src/formatDue";

const TODAY = new Date(2025, 5, 15, 12, 0, 0);

describe("formatDue", () => {
  it("returns empty string for null", () => {
    expect(formatDue(null, false, TODAY)).toBe("");
  });

  it("formats today without time", () => {
    const due = new Date(2025, 5, 15, 0, 0, 0);
    expect(formatDue(due, false, TODAY)).toBe("today");
  });

  it("formats today with time", () => {
    const due = new Date(2025, 5, 15, 14, 30, 0);
    expect(formatDue(due, true, TODAY, "en-GB")).toBe("today 14:30");
  });

  it("formats yesterday", () => {
    const due = new Date(2025, 5, 14, 0, 0, 0);
    expect(formatDue(due, false, TODAY)).toBe("yesterday");
  });

  it("formats yesterday with time", () => {
    const due = new Date(2025, 5, 14, 9, 0, 0);
    expect(formatDue(due, true, TODAY, "en-GB")).toBe("yesterday 09:00");
  });

  it("formats multiple days ago", () => {
    const due = new Date(2025, 5, 10, 0, 0, 0);
    expect(formatDue(due, false, TODAY)).toBe("5 days ago");
  });

  it("formats tomorrow", () => {
    const due = new Date(2025, 5, 16, 0, 0, 0);
    expect(formatDue(due, false, TODAY)).toBe("tomorrow");
  });

  it("formats tomorrow with time", () => {
    const due = new Date(2025, 5, 16, 10, 0, 0);
    expect(formatDue(due, true, TODAY, "en-GB")).toBe("tomorrow 10:00");
  });

  it("formats future date", () => {
    const due = new Date(2025, 5, 25, 0, 0, 0);
    expect(formatDue(due, false, TODAY, "en-US")).toBe("Jun 25");
  });

  it("formats future date with time", () => {
    const due = new Date(2025, 5, 25, 8, 5, 0);
    expect(formatDue(due, true, TODAY, "en-GB")).toBe("25 Jun 08:05");
  });
});

describe("formatDue in the user's locale", () => {
  const due = new Date(2025, 5, 25, 14, 30);

  it("orders day and month and writes the time the locale's way", () => {
    expect(formatDue(due, true, TODAY, "en-GB")).toBe("25 Jun 14:30");
    expect(formatDue(due, true, TODAY, "en-US")).toMatch(/^Jun 25 0?2:30\sPM$/);
  });
});

describe("formatDone", () => {
  const now = new Date(2026, 5, 15, 12, 0);
  const at = (d: number, h = 9) => new Date(2026, 5, d, h, 30);
  it("uses relative words up to a week", () => {
    expect(formatDone(at(15), now)).toBe("today");
    expect(formatDone(at(14, 23), now)).toBe("yesterday");
    expect(formatDone(at(12), now)).toBe("3 days ago");
    expect(formatDone(at(8), now)).toBe("7 days ago");
  });
  it("uses a local date without time beyond a week", () => {
    const out = formatDone(at(7), now);
    expect(out).toBe(at(7).toLocaleDateString(undefined, { day: "numeric", month: "short" }));
    expect(out).not.toMatch(/:/);
  });
  it("adds the year when it differs but is under a year", () => {
    expect(formatDone(new Date(2025, 11, 1), now)).toMatch(/2025/);
  });
  it("counts whole years from 365 days on", () => {
    expect(formatDone(new Date(2025, 5, 15), now)).toBe("a year ago");
    expect(formatDone(new Date(2025, 0, 1), now)).toBe("a year ago");
    expect(formatDone(new Date(2023, 5, 15), now)).toBe("3 years ago");
  });
});
