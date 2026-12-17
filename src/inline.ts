export type InlineToken =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "tag"; text: string; name: string }
  | { type: "email"; text: string }
  | { type: "link"; text: string; href: string }
  | { type: "date"; kind: "due" | "scheduled" | "start" | "done"; date: Date }
  | { type: "field"; key: string; value: string };

const DATE_EMOJI: Record<string, "due" | "scheduled" | "start" | "done"> = {
  "📅": "due",
  "⏳": "scheduled",
  "🛫": "start",
  "✅": "done",
};

// One pass, left to right; the first alternative that matches at a position wins,
// so code spans swallow anything inside them.
const INLINE =
  /`([^`]+)`|\[([\w-]+)::\s*([^\]]*)\]|(📅|⏳|🛫|✅)\s*(\d{4})-(\d{2})-(\d{2})|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|(^|\s)#([\w/-]*[A-Za-z_/-][\w/-]*)/g;

const EMAIL_ONLY = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/;

// Turns a task's display text into renderable pieces: code, tags, emails, links,
// Tasks-plugin dates and unknown [key:: value] fields.
export function tokenizeInline(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let last = 0;
  const pushText = (text: string) => {
    if (text) tokens.push({ type: "text", text });
  };
  const re = new RegExp(INLINE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    let start = m.index;
    if (m[10] !== undefined) start += m[10].length; // keep the whitespace before a tag as text
    pushText(input.slice(last, start));
    if (m[1] !== undefined) tokens.push(EMAIL_ONLY.test(m[1]) ? { type: "email", text: m[1] } : { type: "code", text: m[1] });
    else if (m[2] !== undefined) tokens.push({ type: "field", key: m[2], value: m[3].trim() });
    else if (m[4] !== undefined)
      tokens.push({ type: "date", kind: DATE_EMOJI[m[4]], date: new Date(+m[5], +m[6] - 1, +m[7]) });
    else if (m[8] !== undefined) tokens.push({ type: "link", text: m[8], href: m[8] });
    else if (m[9] !== undefined) tokens.push({ type: "email", text: m[9] });
    else tokens.push({ type: "tag", text: `#${m[11]}`, name: m[11] });
    last = m.index + m[0].length;
  }
  pushText(input.slice(last));
  return tokens;
}
