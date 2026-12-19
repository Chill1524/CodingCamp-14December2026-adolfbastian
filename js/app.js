/**
 * Life Dashboard application script.
 * Single vanilla JavaScript file for the whole dashboard (Req 1.1, 8.3).
 * The sections below mirror the module layout in the design document.
 */

/* ==========================================================================
 * Store: persistence layer
 * localStorage wrapper: KEYS constants (dashboard.tasks, dashboard.quickLinks,
 * dashboard.timerDuration), load(key) with defensive JSON parsing, save(key,
 * value) with soft failure.
 * ========================================================================== */

const Store = {
  KEYS: {
    TASKS: "dashboard.tasks",
    LINKS: "dashboard.quickLinks",
    TIMER_DURATION: "dashboard.timerDuration",
    TASK_SORT: "dashboard.taskSort",
    THEME: "dashboard.theme",
  },

  /**
   * Read and parse a persisted value from Local Storage.
   * Returns the parsed value, or null when the key is missing, the raw
   * value is corrupt/unparsable, or storage access throws (Req 2.4).
   * @param {string} key
   * @returns {*} parsed value or null
   */
  load(key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) {
        return null;
      }
      return JSON.parse(raw);
    } catch (err) {
      console.warn("Store.load: unreadable or corrupt data for key " + key, err);
      return null;
    }
  },

  /**
   * Serialize and write a value to Local Storage.
   * Fails soft on quota, privacy mode, or access exceptions: logs a
   * console warning and continues so the session stays usable (Req 2.5).
   * @param {string} key
   * @param {*} value
   */
  save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("Store.save: could not persist key " + key, err);
    }
  },
};

/* ==========================================================================
 * Clock: greeting widget
 * startClock(), getGreetingSegment(date), renderGreeting(segment):
 * one-second tick updating #clock/#date and re-evaluating the greeting.
 * ========================================================================== */

const clockEl = document.getElementById("clock");
const dateEl = document.getElementById("date");
const greetingEl = document.getElementById("greeting");

/** Greeting text shown for each time-of-day segment (Req 3.3). */
const GREETING_MESSAGES = {
  morning: "Good morning.",
  afternoon: "Good afternoon.",
  evening: "Good evening.",
  night: "Good night."
};

/**
 * Return the time-of-day segment containing `date`'s local time (Req 3.3).
 * Boundaries: morning 05:00-11:59, afternoon 12:00-16:59,
 * evening 17:00-21:59, night 22:00-04:59.
 */
function getGreetingSegment(date) {
  const hours = date.getHours();
  if (hours >= 5 && hours < 12) return "morning";
  if (hours >= 12 && hours < 17) return "afternoon";
  if (hours >= 17 && hours < 22) return "evening";
  return "night";
}

/** Write the greeting message matching `segment` into #greeting (Req 3.3). */
function renderGreeting(segment) {
  greetingEl.textContent = GREETING_MESSAGES[segment];
}

/** Render the current local time into #clock and date into #date (Reqs 3.1, 3.2). */
function renderClock() {
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  dateEl.textContent = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  });
  renderGreeting(getGreetingSegment(now));
}

/**
 * Start the greeting widget: render immediately, then re-render every second
 * so both the time and the greeting stay current across period boundaries
 * without a reload (Reqs 3.1, 3.4).
 */
function startClock() {
  renderClock();
  setInterval(renderClock, 1000);
}

/* ==========================================================================
 * Settings: theme preference
 * Persisted light/dark selection with OS-preference fallback on first visit.
 * ========================================================================== */
const Settings = (() => {
  const rootEl = document.documentElement;
  const toggleEl = document.getElementById("theme-toggle");
  const VALID_THEMES = ["light", "dark"];
  let currentTheme = "light";
  let controlsBound = false;

  function getSystemTheme() {
    try {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch (err) {
      return "light";
    }
  }

  function renderTheme() {
    rootEl.setAttribute("data-theme", currentTheme);
    if (toggleEl) {
      const darkActive = currentTheme === "dark";
      toggleEl.textContent = darkActive ? "☀️ Light mode" : "🌙 Dark mode";
      toggleEl.setAttribute("aria-label", darkActive ? "Switch to light mode" : "Switch to dark mode");
      toggleEl.setAttribute("aria-pressed", String(darkActive));
    }
  }

  function hydrate() {
    const saved = Store.load(Store.KEYS.THEME);
    currentTheme = VALID_THEMES.indexOf(saved) !== -1 ? saved : getSystemTheme();
    renderTheme();
  }

  function toggle() {
    currentTheme = currentTheme === "dark" ? "light" : "dark";
    Store.save(Store.KEYS.THEME, currentTheme);
    renderTheme();
  }

  function bindControls() {
    if (controlsBound || !toggleEl) return;
    controlsBound = true;
    toggleEl.addEventListener("click", toggle);
  }

  return {
    get theme() { return currentTheme; },
    hydrate,
    toggle,
    bindControls,
  };
})();

/* ==========================================================================
 * Timer: focus timer widget
 * Configurable durationMs (hydrated from dashboard.timerDuration),
 * remainingMs/endsAt/running state, start/stop/reset handlers,
 * setDuration(minutes) entry point, tick() recomputing remaining time from
 * Date.now() with zero-clamp completion path and completion cue.
 * ========================================================================== */

/**
 * Focus Timer widget (Req 4).
 *
 * The countdown is anchored to an epoch-millisecond target (`endsAt`) instead
 * of decrementing a counter on each tick, so the displayed remaining time is
 * always `endsAt - Date.now()` clamped to zero and repeated ticks, pauses,
 * and resumes cannot accumulate drift (Req 4.6). Timer countdown state is
 * intentionally ephemeral; the configured duration itself is persisted under
 * `dashboard.timerDuration` and rehydrated on load, so a reload restarts at
 * the chosen session length (design decisions 5 and 11).
 *
 * init() is expected to call Timer.reset() once for the initial idle display
 * showing the configured duration (Reqs 4.1, 10.4) and Timer.bindControls()
 * once for the button and duration-control wiring; both are idempotent so
 * double calls are harmless.
 */
const Timer = (() => {
  const DEFAULT_DURATION_MINUTES = 25; // fallback session length (Reqs 4.1, 10.4)
  const MIN_DURATION_MINUTES = 1; // bounded range (Req 10.1)
  const MAX_DURATION_MINUTES = 120;
  const TICK_MS = 250; // sub-second cadence keeps the display fresh (Req 4.2)

  const displayEl = document.getElementById("timer-display");
  const cardEl = document.getElementById("timer-card");
  const durationEl = document.getElementById("timer-duration");
  const baseTitle = document.title;
  const completionTitle = "Focus session complete!";

  /**
   * Read the persisted session length and normalize it to a whole number
   * of minutes inside the supported range. Missing, corrupt, non-numeric,
   * and out-of-range payloads all fall back to the default 25 minutes
   * (Req 10.4).
   * @returns {number} integer minutes in 1..120
   */
  function readStoredDurationMinutes() {
    const stored = Store.load(Store.KEYS.TIMER_DURATION);
    if (typeof stored !== "number" || !isFinite(stored)) {
      return DEFAULT_DURATION_MINUTES;
    }
    const minutes = Math.round(stored);
    return Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, minutes));
  }

  // Widget state.
  let durationMs = readStoredDurationMinutes() * 60 * 1000; // configurable total
  let remainingMs = durationMs;
  let endsAt = null; // epoch ms target while running, null when idle
  let running = false;
  let intervalId = null;
  let controlsBound = false;

  /** Format a remaining-time value as zero-padded MM:SS (Req 4.1). */
  function formatTime(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");
    return mm + ":" + ss;
  }

  /** Paint the current remainingMs into #timer-display. */
  function render() {
    if (displayEl) {
      displayEl.textContent = formatTime(remainingMs);
    }
  }

  /** Clear the completion cue (flash class and title change). */
  function clearCompletionCue() {
    if (cardEl) {
      cardEl.classList.remove("flash");
    }
    document.title = baseTitle;
  }

  /** Stop counting and freeze remainingMs at its current value (Req 4.3). */
  function halt() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (endsAt !== null) {
      // Freeze the exact remaining time so a later start resumes from here.
      remainingMs = Math.max(0, endsAt - Date.now());
      endsAt = null;
    }
    running = false;
  }

  /** Completion cue: flash the card and flag it in the tab title (Req 4.5). */
  function complete() {
    if (cardEl) {
      cardEl.classList.add("flash");
    }
    document.title = completionTitle;
  }

  /** One countdown tick: derive remaining time from the wall clock. */
  function tick() {
    if (!running || endsAt === null) {
      return;
    }
    remainingMs = endsAt - Date.now();
    if (remainingMs <= 0) {
      // Clamp to zero BEFORE firing the completion cue (Req 4.5).
      remainingMs = 0;
      halt();
      render(); // pins the display to 00:00
      complete();
      return;
    }
    render();
  }

  /**
   * Start (or resume) counting down from the retained remaining time.
   * Re-anchors endsAt so elapsed wall-clock time, not tick counts,
   * drives the display (Reqs 4.2, 4.6).
   */
  function start() {
    if (running) {
      return;
    }
    if (remainingMs <= 0) {
      remainingMs = durationMs; // a start after completion begins a new session
    }
    clearCompletionCue();
    endsAt = Date.now() + remainingMs;
    running = true;
    intervalId = setInterval(tick, TICK_MS);
    tick(); // immediate paint so the display never lags a full tick
  }

  /** Pause and retain the remaining time for a later resume (Req 4.3). */
  function stop() {
    halt();
    render();
  }

  /** Stop counting and restore the display to the configured duration (Reqs 4.4, 10.3). */
  function reset() {
    halt();
    remainingMs = durationMs;
    clearCompletionCue();
    render();
  }

  /**
   * Set the session length from a whole-minute value (Reqs 10.1, 10.2, 10.4).
   * The value is rounded into the supported 1..120 range, persisted under
   * `dashboard.timerDuration`, and applied to `durationMs` so the next
   * reset/completion restores it. While a countdown is running the active
   * `endsAt` anchor is left untouched and the idle display is not repainted;
   * the new length takes effect when the session is next stopped, reset, or
   * completed (Req 10.5). When the timer is idle the remaining time and the
   * MM:SS display update immediately (Req 10.2).
   * @param {number} minutes
   * @returns {number} the clamped minutes value now in effect
   */
  function setDuration(minutes) {
    const raw = typeof minutes === "number" ? minutes : Number(minutes);
    let clamped;
    if (!isFinite(raw)) {
      clamped = DEFAULT_DURATION_MINUTES; // non-numeric input falls back (Req 10.4)
    } else {
      clamped = Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, Math.round(raw)));
    }
    durationMs = clamped * 60 * 1000;
    Store.save(Store.KEYS.TIMER_DURATION, clamped);
    if (durationEl) {
      durationEl.value = String(clamped); // keep the control in sync with state
    }
    if (!running) {
      remainingMs = durationMs;
      clearCompletionCue();
      render(); // immediate idle repaint in MM:SS (Req 10.2)
    }
    return clamped;
  }

  /**
   * Wire the start/stop/reset buttons and the duration control exactly once
   * (Reqs 4.2–4.4, 10.1–10.5). The #timer-duration input listens for both
   * `input` (live edits) and `change`/blur commits; every path routes through
   * setDuration(), which clamps into 1..120, persists, and repaints the idle
   * display while leaving a running countdown untouched. The control is not
   * part of any form, so no submit/preventDefault path is involved.
   */
  function bindControls() {
    if (controlsBound) {
      return;
    }
    controlsBound = true;
    const startButton = document.getElementById("timer-start");
    const stopButton = document.getElementById("timer-stop");
    const resetButton = document.getElementById("timer-reset");
    if (startButton) {
      startButton.addEventListener("click", start);
    }
    if (stopButton) {
      stopButton.addEventListener("click", stop);
    }
    if (resetButton) {
      resetButton.addEventListener("click", reset);
    }
    if (durationEl) {
      // Reflect the hydrated/persisted duration in the control up front.
      durationEl.value = String(Math.round(durationMs / 60000));
      /** Apply the control's value, ignoring a field cleared mid-typing. */
      function applyControlValue() {
        const value = durationEl.value;
        if (String(value).trim() === "") {
          return; // nothing typed yet; keep the model untouched
        }
        setDuration(value);
      }
      durationEl.addEventListener("input", applyControlValue);
      durationEl.addEventListener("change", applyControlValue);
      durationEl.addEventListener("blur", applyControlValue);
    }
  }

  return {
    get durationMs() {
      return durationMs;
    },
    get remainingMs() {
      return remainingMs;
    },
    get running() {
      return running;
    },
    start,
    stop,
    reset,
    setDuration,
    tick,
    bindControls,
  };
})();

/* ==========================================================================
 * Todos: todo list widget
 * tasks model with add(text), edit(id, text), toggle(id), remove(id),
 * and render() rebuilding #task-list; each mutation persists via Store.
 * ========================================================================== */

/**
 * Generate a unique id for a persisted record.
 * Uses crypto.randomUUID() where available and falls back to a
 * timestamp-plus-random string for older Safari builds (Req 7.1).
 * Shared by every widget that needs record ids (tasks and quick links).
 * @returns {string}
 */
function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return (
    "id-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 10)
  );
}

/**
 * To-Do List widget (Req 5).
 *
 * Model: `tasks` is an array of `{ id: string, text: string, done: boolean }`
 * records. Every mutation (add/edit/toggle/remove) updates the model, calls
 * `Store.save(Store.KEYS.TASKS, tasks)` synchronously BEFORE re-rendering,
 * then calls `render()` so storage and the DOM can never drift apart
 * (Reqs 5.1–5.4, 2.1).
 *
 * Contract for the init() wiring (Req 2.3):
 *   Todos.hydrate()      -> load tasks from Store.load with an empty-array
 *                           fallback for missing/corrupt data (Reqs 2.3, 2.4);
 *                           also hydrate the persisted sort mode from
 *                           dashboard.taskSort with an "added" fallback (Req 11.4);
 *                           call once before first render.
 *   Todos.render()       -> rebuild #task-list from applySort(tasks), a
 *                           sorted COPY of the model, so sorting stays a
 *                           render-time projection (Reqs 11.2, 11.3); safe
 *                           to call any time (also exposed for manual
 *                           verification).
 *   Todos.bindControls() -> wire the #task-form submit handler and the
 *                           delegated #task-list listeners exactly once;
 *                           idempotent so double calls are harmless.
 */
const Todos = (() => {
  const formEl = document.getElementById("task-form");
  const inputEl = document.getElementById("task-input");
  const listEl = document.getElementById("task-list");
  const sortEl = document.getElementById("task-sort");

  /** Supported #task-sort values (Req 11.1); anything else degrades to "added". */
  const SORT_MODES = ["added", "newest", "alpha", "completedLast"];

  /** @type {Array<{id: string, text: string, done: boolean}>} */
  let tasks = [];
  /** id of the task currently in inline-edit mode, or null. */
  let editingId = null;
  /** Active sort mode: one of SORT_MODES, default "added" (Reqs 11.1, 11.4). */
  let sortMode = "added";
  let controlsBound = false;

  /**
   * Return an ordered COPY of `list` for the active sort mode (Reqs 11.2, 11.3).
   * The persisted `tasks` model is never mutated, reordered, or rewritten by
   * sorting: every branch works on a fresh copy, and Array#sort's guaranteed
   * stability keeps tasks with equal keys in added order across repeated
   * renders. "added" keeps array order, "newest" reverses it, "alpha"
   * orders by case-insensitive locale comparison of text, and
   * "completedLast" keeps added order within each group while placing
   * completed tasks after uncompleted ones.
   * @param {Array<{id: string, text: string, done: boolean}>} list
   * @returns {Array<{id: string, text: string, done: boolean}>}
   */
  function applySort(list) {
    const copy = list.slice();
    if (sortMode === "newest") {
      copy.reverse();
    } else if (sortMode === "alpha") {
      copy.sort(function (a, b) {
        return a.text.localeCompare(b.text, undefined, { sensitivity: "base" });
      });
    } else if (sortMode === "completedLast") {
      copy.sort(function (a, b) {
        return (a.done === true ? 1 : 0) - (b.done === true ? 1 : 0);
      });
    }
    return copy;
  }

  /**
   * Hydrate the sort mode from Local Storage (Req 11.4). The stored value
   * is whitelisted against SORT_MODES; missing, corrupt, or unsupported
   * payloads fall back to "added" (oldest first). The select's value is
   * synced here so the control reflects the persisted mode after load.
   */
  function hydrateSort() {
    const stored = Store.load(Store.KEYS.TASK_SORT);
    sortMode =
      typeof stored === "string" && SORT_MODES.indexOf(stored) !== -1
        ? stored
        : "added";
    if (sortEl) {
      sortEl.value = sortMode;
    }
  }

  /**
   * Select a sort mode: whitelist it, persist ONLY the mode string under
   * dashboard.taskSort (never the task collection), and re-render so the
   * new ordering applies immediately without a page reload (Reqs 11.2, 11.4;
   * the task array is left untouched per Req 11.3).
   * @param {string} mode
   */
  function setSortMode(mode) {
    sortMode =
      typeof mode === "string" && SORT_MODES.indexOf(mode) !== -1
        ? mode
        : "added";
    if (sortEl && sortEl.value !== sortMode) {
      sortEl.value = sortMode;
    }
    Store.save(Store.KEYS.TASK_SORT, sortMode);
    render();
  }

  /** Persist the current model, then re-render from it (Reqs 2.1, 8.2). */
  function persistAndRender() {
    Store.save(Store.KEYS.TASKS, tasks);
    render();
  }

  /**
   * Add a new uncompleted task with the given text (Req 5.1).
   * Whitespace-only or empty text is rejected without saving or
   * rendering anything (Req 5.5).
   * @param {string} text
   * @returns {boolean} true when a task was added.
   */
  function add(text) {
    const trimmed = String(text == null ? "" : text).trim();
    if (!trimmed) {
      return false;
    }
    tasks.push({ id: createId(), text: trimmed, done: false });
    persistAndRender();
    return true;
  }

  /**
   * Replace the text of the task with the given id (Req 5.3).
   * A whitespace-only/empty submission keeps the old text instead of
   * producing an empty task. Either way the edit mode ends.
   * @param {string} id
   * @param {string} text
   * @returns {boolean} true when the task was found.
   */
  function edit(id, text) {
    const task = tasks.find(function (t) {
      return t.id === id;
    });
    if (!task) {
      return false;
    }
    const trimmed = String(text == null ? "" : text).trim();
    if (trimmed) {
      task.text = trimmed;
    }
    editingId = null;
    persistAndRender();
    return true;
  }

  /**
   * Toggle the completion state of the task with the given id (Req 5.2).
   * @param {string} id
   * @returns {boolean} true when the task was found.
   */
  function toggle(id) {
    const task = tasks.find(function (t) {
      return t.id === id;
    });
    if (!task) {
      return false;
    }
    task.done = !task.done;
    persistAndRender();
    return true;
  }

  /**
   * Remove the task with the given id from the model and storage (Req 5.4).
   * @param {string} id
   */
  function remove(id) {
    tasks = tasks.filter(function (t) {
      return t.id !== id;
    });
    if (editingId === id) {
      editingId = null;
    }
    persistAndRender();
  }

  /**
   * Report whether a persisted entry is shaped like a Task record:
   * a non-null, non-array object carrying a non-empty string `text`.
   * Used to drop corrupt entries (strings, nulls, objects missing
   * fields) during hydration so render() never dereferences a
   * non-task entry (Reqs 2.4, 8.2).
   * @param {*} entry
   * @returns {boolean}
   */
  function isTaskRecord(entry) {
    return (
      entry !== null &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      typeof entry.text === "string" &&
      entry.text.trim() !== ""
    );
  }

  /**
   * Load the task collection from Local Storage into the model (Req 2.3).
   * Missing, corrupt, or non-array persisted data falls back to an empty
   * collection, and valid-JSON-but-wrong-shape payloads are sanitized entry
   * by entry (non-task entries dropped, missing ids regenerated, non-boolean
   * done flags coerced), so the widget always hydrates to a usable model and
   * renders a clean state instead of throwing (Reqs 2.4, 8.2). When
   * sanitization repaired or dropped anything, the healed collection is
   * written back so storage does not stay corrupt.
   */
  function hydrate() {
    hydrateSort(); // persisted sort mode applies before the first render (Req 11.4)
    const stored = Store.load(Store.KEYS.TASKS);
    if (!Array.isArray(stored)) {
      tasks = [];
      editingId = null;
      return;
    }
    let repaired = false;
    tasks = stored.filter(isTaskRecord).map(function (task) {
      const saneId = typeof task.id === "string" && task.id ? task.id : createId();
      const saneDone = task.done === true;
      if (saneId !== task.id || saneDone !== task.done) {
        repaired = true;
      }
      return { id: saneId, text: task.text, done: saneDone };
    });
    if (tasks.length !== stored.length) {
      repaired = true;
    }
    if (repaired) {
      Store.save(Store.KEYS.TASKS, tasks); // heal corrupt persisted payload
    }
    editingId = null;
  }

  /** Build the inline-edit form for a task (class contract: .task-edit-row). */
  function buildEditRow(task) {
    const form = document.createElement("form");
    form.className = "task-edit-row";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "edit-input";
    input.value = task.text;
    input.setAttribute("aria-label", "Edit task text");
    form.appendChild(input);

    const save = document.createElement("button");
    save.type = "submit";
    save.className = "edit-save";
    save.textContent = "Save";
    form.appendChild(save);

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "edit-cancel";
    cancel.textContent = "Cancel";
    form.appendChild(cancel);

    // Commit: replace the text and persist; empty text keeps the old text.
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      edit(task.id, input.value);
    });

    // Cancel: restore the prior text without persisting anything.
    cancel.addEventListener("click", function () {
      editingId = null;
      render();
    });

    // Escape also cancels the edit without persisting.
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        editingId = null;
        render();
      }
    });

    return form;
  }

  /**
   * Rebuild #task-list from the model (Reqs 5.6, 2.4).
   * Each row renders as <li class="task-row" data-id="..."> holding a
   * completion checkbox, <span class="task-label">, and Edit/Delete
   * buttons; completed rows also carry the `done` class so CSS supplies
   * the strikethrough/dim presentation. The row in inline-edit mode
   * carries the `editing` class and holds a .task-edit-row form instead.
   * An empty collection renders an .empty-state placeholder.
   */
  function render() {
    if (!listEl) {
      return;
    }
    listEl.textContent = "";

    if (tasks.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "No tasks yet.";
      listEl.appendChild(empty);
      return;
    }

    applySort(tasks).forEach(function (task) {
      const row = document.createElement("li");
      row.className = "task-row" + (task.done ? " done" : "");
      row.dataset.id = task.id;

      if (editingId === task.id) {
        row.classList.add("editing");
        row.appendChild(buildEditRow(task));
        listEl.appendChild(row);
        const editInput = row.querySelector(".edit-input");
        if (editInput) {
          editInput.focus();
          editInput.select();
        }
        return;
      }

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = task.done;
      checkbox.setAttribute("aria-label", "Mark task complete");
      row.appendChild(checkbox);

      const label = document.createElement("span");
      label.className = "task-label";
      label.textContent = task.text;
      row.appendChild(label);

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "task-edit";
      editButton.textContent = "Edit";
      row.appendChild(editButton);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "task-delete";
      deleteButton.textContent = "Delete";
      row.appendChild(deleteButton);

      listEl.appendChild(row);
    });
  }

  /** Extract the owning row's data-id from an event target. */
  function rowIdFrom(target) {
    const row = target ? target.closest("li.task-row") : null;
    return row ? row.dataset.id : null;
  }

  /**
   * Wire the widget exactly once (Reqs 5.1, 5.2, 5.3, 5.4).
   * The add path uses the form's submit handler so both the Enter key
   * and the Add button work; list interactions use delegated listeners
   * on #task-list keyed off per-row data-id attributes, so re-renders
   * never need fresh listeners.
   */
  function bindControls() {
    if (controlsBound) {
      return;
    }
    controlsBound = true;

    if (formEl) {
      formEl.addEventListener("submit", function (event) {
        event.preventDefault();
        if (add(inputEl ? inputEl.value : "")) {
          if (inputEl) {
            inputEl.value = "";
            inputEl.focus();
          }
        }
      });
    }

    if (listEl) {
      listEl.addEventListener("click", function (event) {
        const id = rowIdFrom(event.target);
        if (id === null) {
          return;
        }
        if (event.target.matches('input[type="checkbox"]')) {
          toggle(id);
          return;
        }
        if (event.target.matches(".task-edit")) {
          editingId = id;
          render();
          return;
        }
        if (event.target.matches(".task-delete")) {
          remove(id);
        }
      });
    }

    // Sort control: persist the mode string and re-render only; the task
    // model and its persisted array are never rewritten here (Reqs 11.2–11.4).
    if (sortEl) {
      sortEl.addEventListener("change", function () {
        setSortMode(sortEl.value);
      });
    }
  }

  return {
    get tasks() {
      return tasks;
    },
    get sortMode() {
      return sortMode;
    },
    add,
    edit,
    toggle,
    remove,
    hydrate,
    applySort,
    setSortMode,
    render,
    bindControls,
  };
})();


/**
 * Quick Links widget (Req 6).
 *
 * Model-first rendering, mirroring the other widgets: every mutation updates
 * the in-memory `links` array, persists it through the Store, and only then
 * re-renders #link-grid from the model, so storage and the DOM cannot drift
 * apart (Reqs 2.2, 8.2).
 *
 * init() contract (task 8):
 *   Links.hydrate()      once, before first paint: seeds the model from
 *                        Local Storage, falling back to [] when the stored
 *                        value is missing, null, or not an array (Reqs 2.3, 2.4).
 *   Links.render()       once after hydrate, so saved links are visible
 *                        without user action (Req 2.3).
 *   Links.bindControls() once: wires the #link-form submit handler and the
 *                        delegated remove listener on #link-grid. Idempotent,
 *                        so a double call is harmless.
 */
const Links = (() => {
  const gridEl = document.getElementById("link-grid");
  const formEl = document.getElementById("link-form");
  const nameInputEl = document.getElementById("link-name");
  const urlInputEl = document.getElementById("link-url");

  /** Model: QuickLink[] with { id, name, url } entries (design data model). */
  let links = [];
  let controlsBound = false;
  let feedbackEl = null; // lazily created inline error message (Req 6.5)

  /**
   * Prefix `https://` onto bare domains ("example.com" becomes
   * "https://example.com") and complete protocol-relative addresses
   * ("//example.com" becomes "https://example.com"); values that already
   * carry a scheme are returned unchanged so the scheme check below is
   * the only gate.
   * @param {string} raw
   * @returns {string}
   */
  function normalizeUrl(raw) {
    const value = String(raw).trim();
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
      return value; // already has a scheme (http:, https:, javascript:, ...)
    }
    if (value.startsWith("//")) {
      return "https:" + value; // protocol-relative address (Req 6.5)
    }
    return "https://" + value;
  }

  /**
   * Parse `url` with the URL constructor and accept only http/https
   * schemes, so javascript:, data:, and other unsafe schemes are rejected.
   * @param {string} url
   * @returns {boolean}
   */
  function isValidHttpUrl(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (err) {
      return false;
    }
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  }

  /** Show (or refresh) the inline validation message inside #link-form. */
  function showFeedback(message) {
    if (!formEl) {
      return;
    }
    if (!feedbackEl) {
      feedbackEl = document.createElement("p");
      feedbackEl.className = "form-error";
      feedbackEl.setAttribute("role", "status");
      feedbackEl.setAttribute("aria-live", "polite");
      formEl.appendChild(feedbackEl);
    }
    feedbackEl.textContent = message;
  }

  /** Clear any inline validation message. */
  function clearFeedback() {
    if (feedbackEl) {
      feedbackEl.textContent = "";
    }
  }

  /**
   * Add a quick link from raw form input. Trims both fields, normalizes the
   * URL, and validates; rejected input shows inline feedback and saves
   * nothing. Accepted input is pushed onto the model, persisted BEFORE the
   * re-render, and rendered as a new button (Reqs 6.3, 6.5, 2.2).
   * @returns {boolean} true when the link was added
   */
  function add(rawName, rawUrl) {
    const name = String(rawName || "").trim();
    const url = normalizeUrl(String(rawUrl || ""));

    if (!name) {
      showFeedback("Please enter a display name for the link.");
      return false;
    }
    if (!String(rawUrl || "").trim()) {
      showFeedback("Please enter a URL for the link.");
      return false;
    }
    if (!isValidHttpUrl(url)) {
      showFeedback("Please enter a valid http(s) URL.");
      return false;
    }

    clearFeedback();
    links.push({ id: createId(), name: name, url: url });
    Store.save(Store.KEYS.LINKS, links); // persist before render (Reqs 2.2, 6.3)
    render();
    return true;
  }

  /**
   * Remove the quick link with the given id from the model and persist the
   * updated collection before re-rendering (Reqs 6.4, 2.2).
   * @param {string} id
   */
  function remove(id) {
    const next = links.filter(function (link) {
      return link.id !== id;
    });
    if (next.length === links.length) {
      return; // nothing matched; leave model, storage, and DOM untouched
    }
    links = next;
    Store.save(Store.KEYS.LINKS, links);
    render();
  }

  /**
   * Rebuild #link-grid from the model. Each link renders as a
   * div.link-item carrying data-id, holding an a.link-button labeled with
   * the display name that opens the URL in a new tab with
   * rel="noopener noreferrer" (Reqs 6.1, 6.2), plus a .link-remove control.
   * An empty collection renders a .empty-state placeholder (Req 2.4).
   */
  function render() {
    if (!gridEl) {
      return;
    }
    gridEl.textContent = "";

    if (links.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "empty-state";
      emptyEl.textContent = "No quick links yet.";
      gridEl.appendChild(emptyEl);
      return;
    }

    links.forEach(function (link) {
      const itemEl = document.createElement("div");
      itemEl.className = "link-item";
      itemEl.setAttribute("data-id", link.id);

      const buttonEl = document.createElement("a");
      buttonEl.className = "link-button";
      buttonEl.setAttribute("href", link.url);
      buttonEl.setAttribute("target", "_blank");
      buttonEl.setAttribute("rel", "noopener noreferrer");
      buttonEl.textContent = link.name;
      itemEl.appendChild(buttonEl);

      const removeEl = document.createElement("button");
      removeEl.type = "button";
      removeEl.className = "link-remove";
      removeEl.setAttribute("aria-label", "Remove " + link.name);
      removeEl.textContent = "\u00d7"; // small × control
      itemEl.appendChild(removeEl);

      gridEl.appendChild(itemEl);
    });
  }

  /**
   * Report whether a persisted entry is shaped like a QuickLink record:
   * a non-null, non-array object with a non-empty string `name` and a
   * string `url` that parses as an http(s) URL. Entries missing fields or
   * carrying non-http urls are dropped during hydration so render() only
   * ever sees safe, well-formed links (Reqs 2.4, 6.2, 8.2).
   * @param {*} entry
   * @returns {boolean}
   */
  function isLinkRecord(entry) {
    return (
      entry !== null &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      typeof entry.name === "string" &&
      entry.name.trim() !== "" &&
      typeof entry.url === "string" &&
      isValidHttpUrl(entry.url)
    );
  }

  /**
   * Seed the model from Local Storage (Req 2.3): Store.load returns null for
   * missing or corrupt data and any non-array value degrades to [] (Req 2.4).
   * A valid-JSON array is sanitized entry by entry — invalid entries
   * (missing name/url, non-http url) are filtered out, missing ids are
   * regenerated — so hydration always yields a usable collection instead of
   * crashing the render path (Reqs 2.4, 8.2). When sanitization changed
   * anything, the healed collection is persisted back over the bad payload.
   */
  function hydrate() {
    const stored = Store.load(Store.KEYS.LINKS);
    if (!Array.isArray(stored)) {
      links = [];
      return;
    }
    let repaired = false;
    links = stored.filter(isLinkRecord).map(function (link) {
      const saneId = typeof link.id === "string" && link.id ? link.id : createId();
      if (saneId !== link.id) {
        repaired = true;
      }
      return { id: saneId, name: link.name, url: link.url };
    });
    if (links.length !== stored.length) {
      repaired = true;
    }
    if (repaired) {
      Store.save(Store.KEYS.LINKS, links); // heal corrupt persisted payload
    }
  }

  /** Wire the add form and the delegated remove control exactly once. */
  function bindControls() {
    if (controlsBound) {
      return;
    }
    controlsBound = true;

    if (formEl) {
      formEl.addEventListener("submit", function (event) {
        event.preventDefault();
        const added = add(
          nameInputEl ? nameInputEl.value : "",
          urlInputEl ? urlInputEl.value : ""
        );
        if (added) {
          formEl.reset(); // clears name and URL fields after a save (Req 6.3)
        }
      });
    }

    if (gridEl) {
      gridEl.addEventListener("click", function (event) {
        const removeEl = event.target.closest
          ? event.target.closest(".link-remove")
          : null;
        if (!removeEl) {
          return;
        }
        const itemEl = removeEl.closest(".link-item");
        if (!itemEl) {
          return;
        }
        remove(itemEl.getAttribute("data-id"));
      });
    }
  }

  return {
    get links() {
      return links;
    },
    hydrate,
    add,
    remove,
    normalizeUrl,
    isValidHttpUrl,
    render,
    bindControls,
  };
})();

/* ==========================================================================
 * Initialization
 * init() on DOMContentLoaded: hydrate tasks/links via Store.load,
 * render widgets, start the clock, reset the timer display, and bind
 * all event listeners.
 * ========================================================================== */
/**
 * Boot the whole dashboard exactly once (Reqs 2.3, 2.4, 3.1, 4.1).
 *
 * Order matters: hydrate models from Local Storage FIRST so the initial
 * renders show previously saved tasks and links without user action (Req 2.3),
 * then render both widgets (an empty collection renders the clean empty
 * state, Req 2.4), start the clock, paint the timer's initial display from
 * the configured duration (Reqs 4.1, 10.4),
 * and finally bind every event listener (timer controls, task form/list,
 * link form/grid). All bind helpers are idempotent, so ordering here cannot
 * cause double wiring.
 */
function init() {
  Settings.hydrate();
  Settings.bindControls();

  Todos.hydrate();
  Links.hydrate();

  Todos.render();
  Links.render();

  startClock();

  Timer.reset();
  Timer.bindControls();

  Todos.bindControls();
  Links.bindControls();
}

/**
 * Run init() exactly once.
 *
 * index.html loads this script with `defer`, so the DOM is parsed before the
 * script executes and the DOMContentLoaded listener below is the normal
 * path. The readyState check also covers cases where execution begins after
 * DOMContentLoaded already fired (e.g. dynamic script injection), where
 * adding only a listener would never run init(). The `initialized` flag
 * guarantees exactly one boot whichever path fires.
 */
let initialized = false;

function bootOnce() {
  if (initialized) {
    return;
  }
  initialized = true;
  init();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootOnce);
} else {
  bootOnce();
}
