import { tokenizeInline } from "../src/inline";

describe("tokenizeInline", () => {
  it("leaves plain text as one token", () => {
    expect(tokenizeInline("Buy milk")).toEqual([{ type: "text", text: "Buy milk" }]);
  });

  it("turns backtick spans into code tokens without the backticks", () => {
    expect(tokenizeInline("Run `npm run build` now")).toEqual([
      { type: "text", text: "Run " },
      { type: "code", text: "npm run build" },
      { type: "text", text: " now" },
    ]);
  });

  it("treats a backticked email address as an email, not as code", () => {
    expect(tokenizeInline("Send to (`korcak@vranovice.eu`) now")).toEqual([
      { type: "text", text: "Send to (" },
      { type: "email", text: "korcak@vranovice.eu" },
      { type: "text", text: ") now" },
    ]);
  });

  it("leaves a date written in prose as plain text", () => {
    const text = "odpoveď starostky na 3 otázky z mailu 2026-11-02 (postup)";
    expect(tokenizeInline(text)).toEqual([{ type: "text", text }]);
  });

  it("finds tags, but not issue-style numbers", () => {
    expect(tokenizeInline("Fix #garden bed #12")).toEqual([
      { type: "text", text: "Fix " },
      { type: "tag", text: "#garden", name: "garden" },
      { type: "text", text: " bed #12" },
    ]);
  });

  it("finds bare email addresses and urls, leaving trailing punctuation out", () => {
    expect(tokenizeInline("Mail a@b.eu or see https://x.org/a?b=1.")).toEqual([
      { type: "text", text: "Mail " },
      { type: "email", text: "a@b.eu" },
      { type: "text", text: " or see " },
      { type: "link", text: "https://x.org/a?b=1", href: "https://x.org/a?b=1" },
      { type: "text", text: "." },
    ]);
  });

  it("reads Tasks-plugin emoji dates as dates", () => {
    expect(tokenizeInline("Pay rent 📅 2026-03-05 ⏳ 2026-03-01")).toEqual([
      { type: "text", text: "Pay rent " },
      { type: "date", kind: "due", date: new Date(2026, 2, 5) },
      { type: "text", text: " " },
      { type: "date", kind: "scheduled", date: new Date(2026, 2, 1) },
    ]);
  });

  it("turns unknown inline fields into key/value tokens", () => {
    expect(tokenizeInline("Plan [project:: Garden]")).toEqual([
      { type: "text", text: "Plan " },
      { type: "field", key: "project", value: "Garden" },
    ]);
  });

  it("does not interpret anything inside code", () => {
    expect(tokenizeInline("run `#!/bin/sh a@b.eu`")).toEqual([
      { type: "text", text: "run " },
      { type: "code", text: "#!/bin/sh a@b.eu" },
    ]);
  });
});
