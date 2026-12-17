import { applyNaturalDate } from "../src/naturalDate";

const tue = new Date(2026, 2, 10, 15, 0); // Tuesday 10 Mar 2026

describe("applyNaturalDate", () => {
  it("turns a trailing 'tomorrow' into a scheduled date", () => {
    expect(applyNaturalDate("Call dentist tomorrow", tue)).toBe("Call dentist [scheduled:: 2026-03-11]");
  });

  it("understands a leading keyword and any letter case", () => {
    expect(applyNaturalDate("Today buy milk", tue)).toBe("buy milk [scheduled:: 2026-03-10]");
  });

  it("maps 'next week' to the coming Monday", () => {
    expect(applyNaturalDate("Review plan next week", tue)).toBe("Review plan [scheduled:: 2026-03-16]");
  });

  it("maps a weekday name to its next occurrence, never today", () => {
    expect(applyNaturalDate("Gym friday", tue)).toBe("Gym [scheduled:: 2026-03-13]");
    expect(applyNaturalDate("Standup tuesday", tue)).toBe("Standup [scheduled:: 2026-03-17]");
  });

  it("leaves text alone when the word is part of a longer phrase or sits mid-sentence", () => {
    expect(applyNaturalDate("Buy tomorrow's milk", tue)).toBe("Buy tomorrow's milk");
    expect(applyNaturalDate("Tell Ann tomorrow about it", tue)).toBe("Tell Ann tomorrow about it");
  });

  it("does nothing when a date is already written out", () => {
    expect(applyNaturalDate("Pay rent tomorrow [due:: 2026-03-20]", tue)).toBe("Pay rent tomorrow [due:: 2026-03-20]");
  });

  it("does not turn the whole text into a date", () => {
    expect(applyNaturalDate("tomorrow", tue)).toBe("tomorrow");
  });
});
