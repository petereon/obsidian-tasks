# Tasks Panel

An [Obsidian](https://obsidian.md) plugin that aggregates every task across your vault into a live sidebar panel with due dates, notifications, and completion tracking.

![Tasks Panel preview](assets/preview.png)

## Features

- **Vault-wide task list** — scans all markdown files; updates in real time as you edit
- **Views by intent** — Today, Upcoming, Inbox and Browse, with a Vault / This note scope, grouping and sorting options, and a History of everything you've completed
- **Inbox triage** — walk undated tasks one at a time and decide: today, tomorrow, next week, waiting or anytime
- **Readable rows** — Inbox and Browse group tasks under their note and heading, other views show the source under each title; tags and links shown as chips, emails as mailto links; actions appear on hover
- **Quick capture** — a `+` button and a command, with natural dates ("Call dentist tomorrow")
- **Due dates** — add `[due:: 2025-06-01]` or `[due:: 2025-06-01 14:30]` to any task
- **Desktop notifications** — fires a notification N minutes before a timed task is due (configurable)
- **Completion timestamps** — checking a task writes `[done:: YYYY-MM-DD HH:MM]` back to the file; unchecking strips it
- **Jump to source** — click a task or its filename to open the note at the exact line
- **Meeting tasks** — tasks linked to a calendar event show the meeting, and undated ones are due when it starts
- **Ribbon badge** — the sidebar icon shows a count of overdue + due-today tasks at a glance

## Installation

### From a release (recommended)

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](../../releases/latest)
2. Create `<vault>/.obsidian/plugins/obsidian-tasks-panel/` and place the three files inside
3. In Obsidian: **Settings → Community plugins → enable Tasks Panel**

### For development

1. Clone this repo directly into your vault's plugins folder (or symlink it there)
2. Run `bun install && bun run build`
3. In Obsidian: **Settings → Community plugins → enable Tasks Panel**

## Usage

Open the panel via the ribbon icon (☑) or **Ctrl/Cmd+P → "Open Tasks panel"**. **Settings → Tasks Panel → Panel side** picks the left or right sidebar.

The panel is organised by what you need to decide:

- **Today** — missed deadlines (**Overdue**, with a one-click "Reschedule all overdue") plus everything due today.
- **Upcoming** — anything due after today.
- **Inbox** — undated tasks nobody has processed yet. The count shows on the tab; **Triage inbox** walks them one at a time (keys: `t` today, `m` tomorrow, `n` next week, `w` waiting, `a` anytime, `s` skip, `Esc` stop).
- **Browse** — everything open, grouped by note and heading. Switch **Group by** to Date to see Overdue, Today, Upcoming, Inbox, **Anytime** (reviewed, intentionally undated) and **Waiting** sections instead.

**Vault / This note** above the list narrows every view to the open note plus notes that link to it; inside the open note, rows show only the heading, not the note name. The icons on the same row are **Search** (opens a field; Esc closes and clears it), **+** (add a task) and **Display options**, which holds **Group by** (date, note and heading, folder, tag or a flat list), **Sort by** (date, priority or note order) — remembered per view — plus **History** and **Refresh**. A flat list shows subtasks on their own rows with their parent as a breadcrumb.

Each row shows the task, then its note and heading underneath where the list isn't already grouped by them (click to open the note at that line). Hover for **Today**, **Tomorrow** and **⋯** (due date, priority, status, anytime, open note). Completed subtasks hide behind a "Show N completed" link and a `1/2 done` progress on the parent's source line. Ticking a task waits three seconds with an **Undo** bar before writing to the file.

### Search

The search field matches task text, note name, heading and tags. Operators: `tag:work`, `note:garden`, `due:today` (also `tomorrow`, `overdue`, `none`), `status:waiting`, `priority:high`. Terms combine; use quotes for phrases.

### Anytime and status

| Syntax | Meaning |
|---|---|
| `[anytime::]` | Reviewed and intentionally undated; leaves the Inbox |
| `- [/]` | In progress |
| `- [?]` | Waiting — leaves Today and the Inbox, shows under Waiting, and sends no notifications |
| `- [-]` | Cancelled |

The row buttons, triage and "Reschedule all overdue" only ever change `[due::]` (keeping its time of day) and clear `[anytime::]`.

### Due dates

| Syntax | Meaning |
|---|---|
| `[due:: 2025-06-01]` | Date-only due date |
| `[due:: 2025-06-01 09:00]` | Date + time (enables notifications) |

Set or update a due date on the current task line with **Ctrl/Cmd+P → "Set due date"** — opens a date/time picker and writes the annotation for you. The same picker is one click away for any task that already has a due date: click its due-date badge directly in the panel, no need to have the note open.

### Recurring tasks

Add `[repeat:: every ...]` to a task that also has a `[due::]` date to make it automatically reschedule instead of staying done forever:

| Syntax | Meaning |
|---|---|
| `[repeat:: every day]` | Every day |
| `[repeat:: every 3 days]` | Every 3 days |
| `[repeat:: every week]` | Every week |
| `[repeat:: every 2 weeks]` | Every 2 weeks |
| `[repeat:: every month]` | Every month |
| `[repeat:: every year]` | Every year |

Set or update it on the current task line with **Ctrl/Cmd+P → "Set repeat interval"** — quick picks for Daily/Weekly/Monthly/Yearly, a custom count + unit for anything else (e.g. every 3 days), and a Clear option to remove it.

`[repeat::]` **requires a `[due::]` date to have any effect** — with no due date it's inert and the task behaves like a normal one-off task.

Completing a recurring task doesn't mark it done: instead of getting a `[done::]` timestamp, its checkbox stays unchecked and its `[due::]` is rewritten to the next occurrence (skipping ahead past any missed cycles if it was badly overdue). No completion history is kept for that task — the panel shows a brief notice ("Advanced to ...") as the only feedback, and a small repeat icon next to the due date marks it as recurring in the list.

### Excluding a task

Add `[tasks-no-collect:: true]` to a task line to keep it off the panel entirely — useful for checklist items in templates or example checkboxes that aren't real tasks. The task stays untouched in the file; it's just skipped during the scan. Use `[tasks-no-collect:: false]` to explicitly keep a task collected.

To exclude every task in a note, add `tasks-no-collect: true` to its frontmatter instead:

```yaml
---
tasks-no-collect: true
---
```

### Ignoring files and folders

For excluding whole folders (like `Templates/`) without editing every note inside them, configure glob patterns under **Settings → Tasks Panel → Ignored files and folders** — one pattern per line:

| Pattern | Meaning |
|---|---|
| `Templates/**` | Everything under the Templates folder |
| `Archive/**/*.md` | Every markdown file anywhere under Archive |
| `Inbox/scratch.md` | One specific file |

`*` matches within a single path segment, `**` matches across segments (including zero). These are real globs, not gitignore shorthand — a bare `Templates` pattern only matches a file literally named `Templates`, not files inside the folder; use `Templates/**` for that. Changes take effect immediately on save, no reload needed.

### Quick-add

Capture a task from anywhere via the **+** button in the panel (hover it to see where the task will go; in This note scope it always goes to the open note) or **Ctrl/Cmd+P → "Quick add task"**. It appends `- [ ] <text>` to the note chosen under **Settings → Tasks Panel → Quick add goes to** — your inbox note (created automatically if missing) or whichever note you have open. A trailing or leading `today`, `tomorrow`, `next week` or weekday name becomes `[due:: date]`, so "Call dentist tomorrow" needs no syntax.

### Notifications

Only tasks with a specific time trigger notifications. Configure the lead time in **Settings → Tasks Panel → Notification threshold** (default: 15 minutes). Click a notification to jump to the task.

## Meeting tasks

If your vault has an events file (YAML with an `events` list of `id`, `summary`, `start`; the [Google Calendar Events](https://github.com/petereon/obsidian-gcal) plugin writes one), tasks can belong to a meeting. A task belongs to it when its line has `[event:: evt-…]`, or its note has an `event` or `events` property with that ID. The two plugins never call each other: Tasks Panel only reads the file.

- The row shows the meeting's title and time.
- A task **without its own `[due::]`** is due when the meeting starts, so it works as preparation: it shows under Upcoming, then Today, and a timed one notifies you beforehand. Nothing is written to your note.
- Once a timed meeting has started (an all-day one: once its day has passed), the task keeps the label and loses that deadline, so action items written during a meeting don't come out due at that meeting.
- Recurring and `[anytime::]` tasks get the label only, as do tasks of declined or cancelled meetings. With several meetings, the nearest one still ahead counts.

Changes to the file show within about ten seconds. Set the file under **Settings → Tasks Panel → Events file** (default `Calendar/events.yaml`; empty turns this off).

## Development

```sh
bun install
bun run dev      # watch + rebuild
bun run build    # production build
bun run test     # jest test suite
```

Requires Obsidian ≥ 1.4.0.

## License

MIT
