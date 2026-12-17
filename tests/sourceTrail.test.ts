import { sourceTrail } from "../src/sourceTrail";

const base = { fileName: "Zahrada Vranovice", heading: "TODO" as string | null };

describe("sourceTrail", () => {
  it("is note then heading", () => {
    expect(sourceTrail(base)).toEqual(["Zahrada Vranovice", "TODO"]);
  });

  it("appends the parent task so a subtask keeps its context", () => {
    expect(sourceTrail(base, "Vymerať a vykolíkovať oba pozemky")).toEqual([
      "Zahrada Vranovice",
      "TODO",
      "Vymerať a vykolíkovať oba pozemky",
    ]);
  });

  it("skips a missing heading and one that just repeats the note name", () => {
    expect(sourceTrail({ ...base, heading: null })).toEqual(["Zahrada Vranovice"]);
    expect(sourceTrail({ ...base, heading: "Zahrada Vranovice" })).toEqual(["Zahrada Vranovice"]);
  });
});
