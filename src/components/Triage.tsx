import React, { useEffect, useRef, useState } from "react";
import { TFile } from "obsidian";
import type { Task } from "../types";
import { resolveNaturalDate } from "../naturalDate";
import { sourceTrail } from "../sourceTrail";
import { scheduleTask, setAnytime, setStatus } from "../TaskToggler";
import { useApp } from "./AppContext";
import { InlineText } from "./InlineText";

interface Choice {
  label: string;
  key: string;
  run: (apply: Applier) => void;
}
interface Applier {
  plan: (word: string) => void;
  status: (s: "waiting") => void;
  anytime: () => void;
}

const CHOICES: Choice[] = [
  { label: "Today", key: "t", run: (a) => a.plan("today") },
  { label: "Tomorrow", key: "m", run: (a) => a.plan("tomorrow") },
  { label: "Next week", key: "n", run: (a) => a.plan("next week") },
  { label: "Waiting", key: "w", run: (a) => a.status("waiting") },
  { label: "Anytime", key: "a", run: (a) => a.anytime() },
  { label: "Skip", key: "s", run: () => {} },
];

// One inbox task at a time: decide when it happens, park it, or skip it.
export function Triage({ tasks, onExit }: { tasks: Task[]; onExit: () => void }) {
  const app = useApp();
  const [queue] = useState(tasks); // fixed on entry, so the count doesn't shrink as writes land
  const [handled, setHandled] = useState<Set<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  const current = queue.find((t) => !handled.has(t.id));

  function choose(choice: Choice) {
    if (!current) return;
    const f = app.vault.getAbstractFileByPath(current.filePath);
    const file = f instanceof TFile ? f : null;
    if (file) {
      choice.run({
        plan: (word) => {
          const date = resolveNaturalDate(word, new Date());
          if (date) void scheduleTask(app.vault, file, current.line, date);
        },
        status: (s) => void setStatus(app.vault, file, current.line, s),
        anytime: () => void setAnytime(app.vault, file, current.line, true),
      });
    }
    setHandled((h) => new Set(h).add(current.id));
  }

  return (
    <div
      className="tasks-triage"
      ref={box}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") return onExit();
        const choice = CHOICES.find((c) => c.key === e.key.toLowerCase());
        if (choice && !e.metaKey && !e.ctrlKey) choose(choice);
      }}
    >
      {current ? (
        <>
          <div className="tasks-triage__progress">
            {handled.size + 1} of {queue.length}
          </div>
          <div className="tasks-triage__title">
            <InlineText text={current.text} />
          </div>
          <div className="tasks-triage__source">{sourceTrail(current).join(" › ")}</div>
          <div className="tasks-triage__choices">
            {CHOICES.map((c) => (
              <button key={c.key} className="tasks-triage__choice" onClick={() => choose(c)}>
                {c.label}
                <kbd>{c.key}</kbd>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="tasks-empty">Inbox cleared.</div>
      )}
      <button className="tasks-triage__exit" onClick={onExit}>
        {current ? "Stop triage" : "Done"}
      </button>
    </div>
  );
}
