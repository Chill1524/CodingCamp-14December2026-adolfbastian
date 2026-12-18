# Design Document

## Overview

The Life Dashboard is a single-page, client-only web application composed of one HTML document, one stylesheet, and one script. On load, the script hydrates persisted state from Local Storage, renders the four widgets (Greeting, Focus Timer, To-Do List, Quick Links), and wires event handlers. Every user action mutates an in-memory model, persists the affected collection to Local Storage, and re-renders the affected widget from that model.

## Key Decisions

1. **Single-page static files, zero dependencies.** `index.html` plus `css/styles.css` plus `js/app.js`, no frameworks, no CDN assets, no build step. This satisfies the stack constraint (Req 1), instant local loading (Req 8.1), and extension-packagability (Req 7.2). System font stack only.
2. **Model-first rendering.** Each widget owns a plain data model (`tasks`, `quickLinks`, timer state, clock state). All rendering derives from these models, so Local Storage contents and the DOM can never drift apart after an action (Reqs 2, 5, 6, 8.2).
3. **Single persistence layer.** One `Store` object wraps `localStorage.getItem`/`setItem` with JSON serialization and defensive parsing. Every mutation path calls the store synchronously after updating the model, satisfying immediate-save criteria (2.1, 2.2).
4. **Timestamp-based timer.** The Focus Timer stores an epoch millisecond target (`endsAt`) while running and computes remaining time from `Date.now()` on each tick. This prevents drift from repeated `setInterval` ticks (Req 4.6) and survives temporary main-thread stalls.
5. **Non-persistent timer by design.** Timer state is intentionally not stored: a reload resets the timer to 25 minutes. Only tasks and quick links are persisted, matching the storage requirements (Req 2) and keeping the persisted schema minimal.
6. **Defensive URL handling.** Quick link URLs are normalized (`https://` prefixed for bare domains) and validated with the `URL` constructor and an http/https scheme check before saving, blocking `javascript:` and other unsafe schemes (Req 6.5). Buttons open links with `rel="noopener"` and `target="_blank"` (Req 6.2).
7. **Graceful storage degradation.** All storage access is wrapped in try/catch. If Local Storage is unavailable (quota, privacy mode), the dashboard still works for the session and logs a console warning; empty or corrupt persisted data falls back to empty collections (Reqs 2.4, error handling below).
8. **Persisted user settings share the defensive-load pattern.** Theme, focus duration, and task sort ordering are stored under `dashboard.*` keys beside the collections, hydrated with clamped defaults when missing, corrupt, or out of range, and applied before first paint so the page never flashes the wrong theme or ordering (Reqs 9.3–9.5, 10.4, 11.4).
9. **Theme via CSS custom properties, not duplicate stylesheets.** All colors and surfaces are defined as custom properties on `:root`; a `data-theme` attribute on the `<html>` element switches token values between light and dark palettes inside the single stylesheet. Toggling rewrites only that attribute, so switching is instant and reload-free (Reqs 9.1–9.2, 8.3).
10. **Sorting is a render-time projection.** The persisted `tasks` array remains the source of truth in added order; `Todos.render()` applies the selected comparator to a copy before building rows. No mutation path writes a reordered array, so round-trip property 1 and storage contents stay untouched (Req 11.3).
11. **Timer duration is configurable state, not a constant.** `durationMs` replaces the hard-coded 25-minute constant, loads from storage with a 25-minute fallback, and drives reset and idle display updates; a running session keeps its `endsAt` anchor untouched, so duration changes defer until the session stops or resets (Reqs 10.1–10.5).

## Architecture

```mermaid
flowchart TD
  subgraph Client ["Browser (no server)"]
    HTML["index.html"]
    CSS["css/styles.css"]
    JS["js/app.js"]
  end

  subgraph JSInternals ["app.js modules (plain objects/functions)"]
    Store["Store (localStorage wrapper)"]
    Settings["Settings (theme/duration/sort)"]
    Clock["Clock (greeting widget)"]
    Timer["FocusTimer"]
    Todos["TodoList"]
    Links["QuickLinks"]
  end

  HTML --> CSS
  HTML --> JS
  JS --> Store
  Store --> LS[("window.localStorage")]
  Settings --> Store
  Clock --> JS
  Timer --> Store
  Todos --> Store
  Links --> Store
```

### Page layout

`index.html` renders a header (Greeting widget) and a grid of three cards: Focus Timer, To-Do List, and Quick Links. Static markup defines widget containers with stable `id` attributes; `app.js` fills their dynamic interiors. The layout uses CSS Grid with a single responsive breakpoint so the page remains usable at narrow widths without media-query-heavy complexity.

## Components and Interfaces

All code lives in `js/app.js`, organized as small, plainly named sections with JSDoc-style comments. No classes or module bundlers are required; the file uses an IIFE or top-level `const` declarations to avoid global leakage.

### Store (persistence layer)

```
Store = {
  load(key)            -> parsed value or null on missing/corrupt data
  save(key, value)      -> serialized write, fails soft (try/catch, console.warn)
  KEYS = { TASKS: "dashboard.tasks", LINKS: "dashboard.quickLinks",
           THEME: "dashboard.theme", TIMER_DURATION: "dashboard.timerDuration",
           TASK_SORT: "dashboard.taskSort" }
}
```

### Settings (theme, duration, sort hydration)

```
Settings = {
  theme                 -> "light" | "dark" (state)
  durationMinutes       -> integer 1..120 (state, default 25)
  taskSort              -> "added" | "newest" | "alpha" | "completedLast" (state, default "added")
  applyTheme()          -> sets document.documentElement data-theme attribute
  toggleTheme()          -> flips theme, persists, applies (Reqs 9.1–9.3)
  setDuration(minutes)  -> clamps, persists, updates idle timer display (Reqs 10.1–10.2, 10.4–10.5)
  setTaskSort(mode)     -> validates, persists, re-renders task list (Reqs 11.1–11.4)
}
```

- First paint resolves the theme before rendering widgets: stored value wins; otherwise `prefers-color-scheme: dark` selects dark, anything else light; unsupported stored values degrade to that same default (Reqs 9.4–9.5).
- Duration parses to an integer clamped into 1..120 with a 25-minute fallback for missing/corrupt/out-of-range payloads (Req 10.4).
- Sort mode whitelisted against the four supported values with an "added" fallback (Req 11.4).


### Clock (Greeting widget)

```
startClock()                 -> sets #clock text and #date text, picks greeting
getGreetingSegment(date)     -> "morning" | "afternoon" | "evening" | "night"
renderGreeting(segment)      -> writes greeting text into #greeting
```

- Interval of 1000 ms updates time; greeting re-evaluated on the same tick so a period change while open updates without reload (Req 3.4). The displayed time therefore never trails the system clock by more than one second, satisfying 3.1.
- Date formatted with `toLocaleDateString` with explicit weekday, month, and day fields for readability (Req 3.2). Locale left to the browser default so each user sees an appropriate format.
- Segment boundaries: morning 05:00–11:59, afternoon 12:00–16:59, evening 17:00–21:59, night 22:00–04:59 (Req 3.3).

### FocusTimer widget

```
Timer = {
  durationMs            -> configurable total (default 25 * 60 * 1000)
  remainingMs            -> number (state)
  endsAt                 -> number | null (state while running)
  running                -> boolean (state)
  start() stop() reset() -> control handlers (Req 4.2–4.4)
  setDuration(minutes)   -> clamps 1..120, persists, repaints idle display (Reqs 10.1–10.5)
  tick()                 -> recomputes remaining from Date.now(), renders, completes
}
```

- `durationMs` hydrates from `Store.load(KEYS.TIMER_DURATION)` with a 25-minute fallback for missing/corrupt/out-of-range values (Req 10.4); reset restores `durationMs` rather than a fixed constant (Req 10.3).
- `start()` sets `endsAt = Date.now() + remainingMs` and starts a 250 ms `setInterval`; `stop()` clears the interval and freezes `remainingMs`; `reset()` stops and restores `durationMs` (Reqs 4.2–4.4).
- Duration changes update the idle display immediately; while `running` is true the active `endsAt` anchor is left untouched and the new duration applies on the next stop/reset/completion (Req 10.5).
- Completion: when `remainingMs <= 0`, the interval is cleared, the display is pinned to `00:00`, the timer card flashes a completion class, and a short `Audio`-free visual cue (CSS animation plus `document.title` change) notifies the user (Req 4.5).
- Display format is `MM:SS`, updated from wall-clock arithmetic each tick, so accumulated drift cannot occur (Req 4.6).

### TodoList widget

```
Todos = {
  tasks: Task[]            -> model (Req 5)
  add(text) edit(id, text) toggle(id) remove(id)
  sortMode                 -> "added" | "newest" | "alpha" | "completedLast" (Req 11)
  applySort(list)          -> returns an ordered copy; never mutates tasks (Req 11.3)
  render()                 -> rebuilds #task-list from applySort(tasks)
}
```

- Add form submits through a `submit` handler so both Enter and the Add button work; trimmed text is rejected when empty (Reqs 5.1, 5.5).
- Each rendered row shows a completion checkbox, the label, and Edit/Delete buttons. Edit swaps the label for an inline text input with Save/Cancel; committing replaces the text and persists (Req 5.3).
- Toggle applies a `done` class that strikes through and dims the label (Reqs 5.2, 5.6).
- Every mutation updates `tasks`, calls `Store.save(KEYS.TASKS, tasks)`, and calls `render()` (Reqs 5.1–5.4, 2.1).
- Sort comparators: "added" keeps array order; "newest" reverses it; "alpha" orders by case-insensitive locale comparison of text; "completedLast" keeps added order within each group but places done tasks after uncompleted ones. The sort control (`#task-sort`) persists its mode and re-renders only (Reqs 11.1–11.4).

### QuickLinks widget

```
Links = {
  links: QuickLink[]        -> model (Req 6)
  add(name, url) remove(id)
  normalizeUrl(raw)         -> "https://" prefix for bare domains, else raw
  isValidHttpUrl(url)       -> URL constructor + scheme check
  render()                  -> rebuilds #link-grid
}
```

- Add form has name and URL fields; validation trims both, normalizes, and verifies the URL parses with an `http:` or `https:` scheme; invalid input is rejected with inline feedback and nothing is saved (Req 6.5).
- Each link renders as a button labeled with the display name, anchored to open the target in a new tab with `rel="noopener noreferrer"` (Reqs 6.1–6.3).
- Each link also carries a small remove control; removal updates the model and persists (Req 6.4, 2.2).

### Initialization

```
init() -> hydrate tasks/links via Store.load (fallback []),
          hydrate settings (theme via Store/prefers-color-scheme, duration, task sort)
          and apply the theme before widget rendering (Reqs 9.3–9.5, 10.4, 11.4),
          render TodoList and QuickLinks (Req 2.3, 2.4),
          startClock() (Req 3), reset Timer display to the configured duration (Req 4.1, 10.3),
          bind all event listeners (widget controls plus theme toggle,
          duration control, and sort control)
```

`init()` runs on `DOMContentLoaded`.

## Data Models

Persisted under the `dashboard.` key prefix, JSON-serialized:

```
Task = {
  id: string        // crypto.randomUUID() with fallback for older Safari
  text: string      // trimmed, non-empty
  done: boolean     // completion state
}

tasks: Task[]                    // key "dashboard.tasks"

QuickLink = {
  id: string
  name: string      // trimmed, non-empty display label
  url: string        // absolute http(s) URL string
}

quickLinks: QuickLink[]          // key "dashboard.quickLinks"

theme: string                     // key "dashboard.theme", "light" | "dark"

timerDuration: number             // key "dashboard.timerDuration", integer minutes 1..120, default 25

taskSort: string                  // key "dashboard.taskSort", "added" | "newest" | "alpha" | "completedLast", default "added"
```

Timer and clock state remain intentionally ephemeral and live only in module variables. Theme, timer duration, and task sort ordering are persisted settings hydrated with clamped defaults, mirroring the defensive pattern applied to the collections. IDs are generated with `crypto.randomUUID()` where available and a timestamp-plus-random fallback otherwise, since UUID support postdates some Safari versions the compatibility requirement targets (Req 7.1).

## Error Handling

- **Corrupt or missing storage data:** `Store.load` try/catches JSON parsing; on failure it returns `null` and the caller seeds an empty collection, so a corrupt payload degrades to a clean, usable dashboard instead of a broken page (Req 2.4).
- **Storage unavailable (private mode, quota, disabled):** `Store.save` catches `QuotaExceededError` and access exceptions, logs a `console.warn`, and continues in-memory; the session remains fully functional (Req 2.5 scope preserved, no crashes).
- **Empty or whitespace task text:** rejected at the boundary, never saved or rendered (Req 5.5).
- **Invalid quick link input:** empty name, empty URL, unparsable URL, or non-http scheme rejected with inline form feedback; nothing persisted (Req 6.5).
- **Edit cancel:** restores the prior task text without persisting a change.
- **Completion edge:** a tick that observes `remainingMs <= 0` clamps the display to zero before firing the completion cue, preventing negative displays.
- **Corrupt or out-of-range settings:** theme, duration, and sort values hydrate through the same null-on-corrupt load path; unsupported theme or sort strings fall back to the documented defaults and out-of-range durations clamp or fall back to 25 minutes, so no settings payload can break first paint (Reqs 9.5, 10.4, 11.4).
- **Duration change while running:** the active countdown is never recalculated mid-session; the new value is stored and takes effect on the next idle display update (Req 10.5).

## Testing Strategy

The project's non-functional requirements explicitly exclude test setup (NFR-1), and the behavior is UI rendering, Local Storage side effects, and DOM interaction — not algorithmic logic that rewards property-based testing. The fitting strategy is a scripted manual verification pass, executed once after implementation against the acceptance criteria, with the checklist below recorded in `tasks.md` as concrete verification tasks. Cross-browser checks (Chrome, Firefox, Edge, Safari) cover the four load-and-interact criteria listed below.

Manual verification checklist mapped to requirements:

1. Open `index.html` directly from the filesystem; confirm all four widgets render and no console errors (Reqs 1.1–1.2, 2.4).
2. Add, toggle, edit, and delete tasks; reload the page and confirm state matches exactly (Reqs 5.1–5.4, 2.1, 2.3).
3. Submit whitespace-only task text; confirm no task appears (Req 5.5).
4. Add a quick link with a bare domain (`example.com`) and one with a full URL; click both and confirm new-tab navigation; reload and confirm persistence (Reqs 6.1–6.3, 2.2).
5. Attempt to add a link with an empty name, an empty URL, and a `javascript:alert(1)` URL; confirm all are rejected (Req 6.5).
6. Run the timer briefly, stop, resume, confirm resume continues from the retained time; reset and confirm 25:00 restored (Reqs 4.2–4.4).
7. Temporarily shorten `DURATION_MS` and let a countdown reach zero; confirm the display pins to 00:00 and the completion cue fires (Reqs 4.5–4.6).
8. Confirm time, date, and greeting; leave the tab open across a period boundary (or stub the clock) and confirm the greeting updates live (Reqs 3.1–3.4).
9. Repeat steps 1–2 and 6 in each of Chrome, Firefox, Edge, and Safari (Req 7.1).
10. Toggle light/dark repeatedly; confirm instant application, persistence across reload, OS-preference default on a fresh profile, and no unreadable contrast in either mode (Reqs 9.1–9.5).
11. Change the timer duration (including boundary values 1 and 120 and invalid entries); confirm the idle display repaints, reset restores the chosen duration, reload keeps the choice, and a running countdown is unaffected until stopped or reset (Reqs 10.1–10.5).
12. Cycle all sort modes with a mixed list of completed and uncompleted tasks; confirm immediate re-render, correct ordering per mode, unchanged persisted task order in Local Storage, and that add/edit/delete still target the right entries (Reqs 11.1–11.4).
13. Corrupt each settings key in turn (`dashboard.theme`, `dashboard.timerDuration`, `dashboard.taskSort`); reload and confirm default-value fallbacks with no console errors (Reqs 9.5, 10.4, 11.4).

## Correctness Properties

Generated-input property tests do not fit this feature: the observable behavior is DOM rendering, Local Storage side effects, and timer/clock interaction with wall-clock time, and the requirements exclude test setup (NFR-1). The properties below are therefore example-based correctness statements verified by the scripted manual checklist in the Testing Strategy section, not property-based tests. Each is a universal statement that must hold for every interaction of its kind.

### Property 1: Task round trip

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 2.1, 2.3** — After any sequence of add, toggle, edit, and delete actions followed by a page reload, the rendered task list equals the list produced by the same actions without the reload, because every mutation persists before render.

### Property 2: Quick link round trip and validation gate

**Validates: Requirements 6.1, 6.3, 6.4, 6.5, 2.2** — Every accepted quick link (non-empty name, http/https URL after normalization) is rendered as a working button and survives reload; every rejected submission (empty name, empty or unparsable URL, non-http scheme) leaves both the rendered list and persisted storage unchanged.

### Property 3: Timer accuracy invariant

**Validates: Requirements 4.2, 4.3, 4.4, 4.6** — At every moment while the timer runs, the displayed remaining time equals `endsAt - Date.now()` clamped to zero, so repeated ticks, pauses, and resumes never accumulate drift.

### Property 4: Greeting segment consistency

**Validates: Requirements 3.1, 3.2, 3.3, 3.4** — For every rendered frame, the displayed greeting segment is the segment that contains the current system time, the displayed time never trails the system clock by more than one second, and the displayed date is the current local date.

### Property 5: Clean-empty-state safety

**Validates: Requirements 2.4, 2.5, 1.2** — For any initial storage state (empty, missing, corrupt), the dashboard loads without errors, renders usable empty widgets, and functions entirely from local files with no network persistence dependency.

### Property 6: Settings round trip and sort immutability

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4** — After any sequence of theme toggles, duration changes, and sort selections followed by a page reload, the rendered theme, timer duration, and task ordering equal the pre-reload results, because each setting persists on change; simultaneously, the persisted task array remains byte-identical to what sorting-blind mutations alone would produce, because sorting never writes the collection.
