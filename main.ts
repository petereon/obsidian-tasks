import { normalizePath, Notice, parseYaml, Plugin, TFile } from "obsidian";
import { indexEvents, noteEventIds } from "./src/events";
import { detectViewLocale } from "./src/locale";
import { parseTasksFromFile, resolveProject, shouldExcludeFile } from "./src/TaskParser";
import { TaskStore } from "./src/TaskStore";
import { advanceRecurringTask, setStatus, toggleTask } from "./src/TaskToggler";
import { DUE_REGEX, DUE_REGEX_GLOBAL, formatDueAnnotation } from "./src/dueDate";
import { nextOccurrence } from "./src/Recurrence";
import { formatDue } from "./src/formatDue";
import { matchesAnyPattern } from "./src/globMatch";
import { countAttentionTasks } from "./src/ribbonBadge";
import { TASK_PANEL_VIEW_TYPE, TaskPanelView } from "./src/views/TaskPanelView";
import { DueDateModal } from "./src/modals/DueDateModal";
import { QuickAddModal } from "./src/modals/QuickAddModal";
import { RepeatIntervalModal } from "./src/modals/RepeatIntervalModal";
import { PriorityModal } from "./src/modals/PriorityModal";
import { addQuickTask } from "./src/QuickAdd";
import { formatRepeatAnnotation, parseRepeatRule, REPEAT_REGEX_GLOBAL } from "./src/repeatRule";
import { formatPriorityAnnotation, parsePriority, PRIORITY_REGEX_GLOBAL } from "./src/priority";
import { Notifier } from "./src/Notifier";
import { TasksSettingsTab } from "./src/SettingsTab";
import { DEFAULT_SETTINGS, type PluginSettings } from "./src/settings";

export default class ObsidianTasksPlugin extends Plugin {
  private store: TaskStore = new TaskStore();
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private notifier!: Notifier;
  private eventsStamp = "";
  settings: PluginSettings = { ...DEFAULT_SETTINGS };

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async onload(): Promise<void> {
    detectViewLocale();
    await this.loadSettings();

    this.notifier = new Notifier(this.app);
    this.addSettingTab(new TasksSettingsTab(this.app, this));

    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }

    let day = new Date().toDateString();
    this.registerInterval(
      window.setInterval(() => {
        if (day !== (day = new Date().toDateString())) this.store.refresh(); // meeting deadlines move with the day
        this.notifier.check(this.store.getAllTasks(), this.settings.notifyThresholdMinutes);
      }, 60_000),
    );

    this.registerView(
      TASK_PANEL_VIEW_TYPE,
      (leaf) =>
        new TaskPanelView(leaf, this.store, () => this.initialScan(), {
          onQuickAdd: (target) => this.quickAdd(target),
          getQuickAddDestination: () => this.quickAddDestination(),
          getPrefs: () => this.settings.viewPrefs,
          onPrefsChange: (prefs) => {
            this.settings.viewPrefs = prefs;
            void this.saveSettings();
          },
        })
    );

    this.addCommand({
      id: "open-tasks-panel",
      name: "Open Tasks panel",
      callback: () => void this.activateView(),
    });

    this.addCommand({
      id: "set-due-date",
      name: "Set due date",
      editorCallback: (editor) => {
        const line = editor.getCursor().line;
        const lineText = editor.getLine(line);
        if (!/^\s*- \[.\]/.test(lineText)) return;

        const match = lineText.match(DUE_REGEX);
        let initialDate: Date | null = null;
        let initialHasTime = false;
        if (match) {
          const [, dateStr, timeStr] = match;
          const [y, mo, d] = (dateStr as string).split("-").map(Number);
          if (timeStr) {
            const [h, mi] = (timeStr as string).split(":").map(Number);
            initialDate = new Date(y, mo - 1, d, h, mi, 0);
            initialHasTime = true;
          } else {
            initialDate = new Date(y, mo - 1, d, 0, 0, 0);
          }
        }

        new DueDateModal(this.app, initialDate, initialHasTime, (date, hasTime) => {
          let updated = lineText.replace(DUE_REGEX_GLOBAL, "").replace(/\s+$/, "");
          if (date !== null) {
            updated = `${updated} ${formatDueAnnotation(date, hasTime)}`;
          }
          editor.setLine(line, updated);
        }).open();
      },
    });

    this.addCommand({
      id: "set-repeat-interval",
      name: "Set repeat interval",
      editorCallback: (editor) => {
        const line = editor.getCursor().line;
        const lineText = editor.getLine(line);
        if (!/^\s*- \[.\]/.test(lineText)) return;

        const initialRule = parseRepeatRule(lineText);

        new RepeatIntervalModal(this.app, initialRule, (rule) => {
          let updated = lineText.replace(REPEAT_REGEX_GLOBAL, "").replace(/\s+$/, "");
          if (rule !== null) {
            updated = `${updated} ${formatRepeatAnnotation(rule)}`;
          }
          editor.setLine(line, updated);
        }).open();
      },
    });

    this.addCommand({
      id: "set-priority",
      name: "Set priority",
      editorCallback: (editor) => {
        const line = editor.getCursor().line;
        const lineText = editor.getLine(line);
        if (!/^\s*- \[.\]/.test(lineText)) return;

        const initialPriority = parsePriority(lineText);

        new PriorityModal(this.app, initialPriority, (priority) => {
          let updated = lineText.replace(PRIORITY_REGEX_GLOBAL, "").replace(/\s+$/, "");
          if (priority !== null) {
            updated = `${updated} ${formatPriorityAnnotation(priority)}`;
          }
          editor.setLine(line, updated);
        }).open();
      },
    });

    this.addCommand({
      id: "quick-add-task",
      name: "Quick add task",
      callback: () => this.quickAdd(),
    });

    this.app.workspace.onLayoutReady(() => {
      // The ribbon dock isn't guaranteed to be laid out yet during onload (most
      // visible on a fresh install / mobile) — adding the icon before that can
      // leave it invisible until some unrelated layout change repaints the ribbon.
      this.setupRibbonIcon();
      // Polled rather than watched: any writer counts (a plugin, sync, an editor), and a stat is cheap.
      this.registerInterval(window.setInterval(() => void this.loadEvents(), 10_000));
      void this.loadEvents().then(() => this.initialScan()).then(() => {
        this.notifier.check(this.store.getAllTasks(), this.settings.notifyThresholdMinutes);
      });
    });

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        this.scheduleReparse(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (abstractFile) => {
        if (abstractFile instanceof TFile) {
          this.store.removeFile(abstractFile.path);
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (abstractFile, oldPath) => {
        if (abstractFile instanceof TFile) {
          this.store.removeFile(oldPath);
          void this.parseFile(abstractFile);
        }
      })
    );
  }

  onunload(): void {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
  }

  async initialScan(): Promise<void> {
    const files = this.app.vault.getMarkdownFiles();
    await Promise.all(files.map((file) => this.parseFile(file)));
  }

  // Plain data: the events YAML, re-read when it changes. A missing file or empty setting means no meeting links;
  // one that cannot be parsed (half written) keeps the last good copy and is tried again.
  async loadEvents(): Promise<void> {
    const path = this.settings.eventsFile && normalizePath(this.settings.eventsFile);
    const { adapter } = this.app.vault;
    try {
      const stat = path ? await adapter.stat(path) : null;
      const stamp = stat ? `${path}|${stat.mtime}|${stat.size}` : "";
      if (stamp === this.eventsStamp) return;
      this.store.setEvents(stat ? indexEvents(parseYaml(await adapter.read(path))) : new Map());
      this.eventsStamp = stamp;
    } catch (e) {
      console.warn("tasks-panel: could not read the events file", e);
    }
  }

  private scheduleReparse(file: TFile): void {
    const existing = this.debounceTimers.get(file.path);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.debounceTimers.delete(file.path);
      void this.parseFile(file);
    }, 500);
    this.debounceTimers.set(file.path, timer);
  }

  private async parseFile(file: TFile): Promise<void> {
    const cache = this.app.metadataCache.getFileCache(file);
    if (
      shouldExcludeFile(cache?.frontmatter) ||
      matchesAnyPattern(file.path, this.settings.ignorePatterns) ||
      !cache?.listItems?.some((item) => item.task !== undefined)
    ) {
      this.store.removeFile(file.path);
      return;
    }
    const content = await this.app.vault.cachedRead(file);
    const newTasks = parseTasksFromFile(file.path, content, cache.listItems ?? [], {
      project: resolveProject(cache.frontmatter, file.parent?.path),
      headings: (cache.headings ?? []).map((h) => ({ line: h.position.start.line, text: h.heading })),
      events: noteEventIds(cache.frontmatter),
    });

    // Detect tasks that just became completed (editor check or panel check) and
    // lack a [done:: ...] annotation. Only fires when we have prior store data —
    // skips initial scan so pre-existing [x] tasks are not retroactively annotated.
    const oldById = new Map(this.store.getFileTasks(file.path).map((t) => [t.id, t]));
    const needsAnnotation = newTasks.filter((t) => {
      const old = oldById.get(t.id);
      return t.status === "done" && !t.completedAt && old !== undefined && !old.completed;
    });
    const needsStrip = newTasks.filter((t) => !t.completed && t.completedAt !== undefined);

    if (needsAnnotation.length > 0 || needsStrip.length > 0) {
      // Write annotations — vault.process fires changed again, but next parse
      // will find completedAt set (or unset) and take no action.
      for (const task of needsAnnotation) {
        if (task.repeat && task.due) {
          const nextDue = nextOccurrence(task.due, task.repeat, new Date());
          await advanceRecurringTask(this.app.vault, file, task.line, nextDue, task.hasTime);
          new Notice(`Advanced to ${formatDue(nextDue, task.hasTime)}`);
        } else {
          await toggleTask(this.app.vault, file, task.line, true);
        }
      }
      for (const task of needsStrip) {
        // Keep the checkbox as the user left it (e.g. [/] or [?]); only drop the stale stamp.
        await setStatus(this.app.vault, file, task.line, task.status);
      }
      // Let the subsequent changed event re-parse and update store
      return;
    }

    this.store.updateFile(file.path, newTasks);
  }

  private setupRibbonIcon(): void {
    const ribbonEl = this.addRibbonIcon("check-square", "Open Tasks panel", () => {
      void this.activateView();
    });
    ribbonEl.style.position = "relative";
    const badgeEl = ribbonEl.createEl("span", { cls: "tasks-ribbon-badge" });
    badgeEl.style.display = "none";

    const updateBadge = () => {
      const count = countAttentionTasks(this.store.getAllTasks(), new Date());
      if (count > 0) {
        badgeEl.textContent = String(count);
        badgeEl.style.display = "";
      } else {
        badgeEl.style.display = "none";
      }
    };
    this.store.subscribe(updateBadge);
  }

  /** Where quick add puts a task, for the panel's + tooltip. */
  private quickAddDestination(): string {
    if (this.settings.quickAddTarget === "current") return "the open note";
    return this.settings.quickAddInboxPath || "your inbox note (not set)";
  }

  private quickAdd(force?: "current"): void {
    const current = force === "current" || this.settings.quickAddTarget === "current";
    const path = current ? this.app.workspace.getActiveFile()?.path : this.settings.quickAddInboxPath;
    if (!path) {
      new Notice(current ? "Open a note first, then add a task." : "Set a quick-add inbox note in Tasks Panel settings first.");
      return;
    }
    new QuickAddModal(this.app, async (text) => {
      await addQuickTask(this.app.vault, path, text);
      new Notice(`Added to ${path}`);
    }).open();
  }

  async movePanel(): Promise<void> {
    const { workspace } = this.app;
    if (workspace.getLeavesOfType(TASK_PANEL_VIEW_TYPE).length === 0) return;
    workspace.detachLeavesOfType(TASK_PANEL_VIEW_TYPE);
    await this.activateView();
  }

  private async activateView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(TASK_PANEL_VIEW_TYPE)[0];
    if (!leaf) {
      const side = this.settings.panelSide === "left" ? workspace.getLeftLeaf(false) : workspace.getRightLeaf(false);
      leaf = side ?? workspace.getLeaf(true);
      await leaf.setViewState({ type: TASK_PANEL_VIEW_TYPE, active: true });
    }
    workspace.revealLeaf(leaf);
  }
}
