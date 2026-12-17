import React from "react";
import { formatDue } from "../formatDue";
import { tokenizeInline } from "../inline";
import { usePanel } from "./PanelContext";

const DATE_PREFIX = { due: "due", scheduled: "planned", start: "starts", done: "done" } as const;

// Renders a task's text with code, tags, links, emails, dates and fields as readable chips.
export function InlineText({ text }: { text: string }) {
  const { onSearch } = usePanel();
  return (
    <>
      {tokenizeInline(text).map((tok, i) => {
        switch (tok.type) {
          case "text":
            return <React.Fragment key={i}>{tok.text}</React.Fragment>;
          case "code":
            return <code key={i} className="tasks-chip tasks-chip--code">{tok.text}</code>;
          case "email":
            return (
              <a key={i} className="tasks-chip tasks-chip--email" href={`mailto:${tok.text}`} onClick={(e) => e.stopPropagation()}>
                {tok.text}
              </a>
            );
          case "link":
            return (
              <a key={i} className="tasks-chip tasks-chip--link" href={tok.href} onClick={(e) => e.stopPropagation()}>
                {tok.text.replace(/^https?:\/\//, "")}
              </a>
            );
          case "tag":
            return (
              <button
                key={i}
                className="tasks-chip tasks-chip--tag"
                title={`Search ${tok.text}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSearch(`tag:${tok.name}`);
                }}
              >
                {tok.text}
              </button>
            );
          case "date":
            return (
              <span key={i} className="tasks-chip tasks-chip--date">
                {DATE_PREFIX[tok.kind]} {formatDue(tok.date, false)}
              </span>
            );
          case "field":
            return (
              <span key={i} className="tasks-chip tasks-chip--field">
                {tok.key}: {tok.value}
              </span>
            );
        }
      })}
    </>
  );
}
