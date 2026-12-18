# Implementation Plan

## Overview

This plan implements the Life Dashboard defined in the requirements and design documents: a single-page, framework-free web app with one HTML file, one stylesheet in `css/`, and one script in `js/`, persisting tasks, quick links, and user settings (theme, focus duration, task sort ordering) in Local Storage and providing Greeting, Focus Timer, To-Do List, and Quick Links widgets. Every task is a concrete coding activity in `index.html`, `css/styles.css`, or `js/app.js`, traced to the requirement IDs it satisfies.

## Notes

- The design's correctness properties 1 and 2 are realized by tasks 6 and 7 (persist-before-render mutations and validation gates), property 3 by task 5 (`endsAt`-based countdown), property 4 by task 4 (one-second clock tick with live greeting re-evaluation), and property 5 by task 3 (defensive storage parsing) together with task 8 (empty-state hydration).
- Task 5's completion path must clamp remaining time to zero before firing the completion cue; keep the 25-minute default duration reachable in the final code.
- No automated tests, test runners, or additional files beyond `index.html`, `css/styles.css`, and `js/app.js` are created, per the folder rules and NFR-1.
- Correctness property 6 is realized by task group 10: each setting persists on change with defensive defaults, and task sorting renders from a copy so the persisted task array is never reordered (Reqs 9–11).

## Tasks

- [x] 1. Create project skeleton: `index.html` with widget containers (`#greeting`, `#clock`, `#date`, timer card, task list card, quick links card), `css/` and `js/` folders linked via single stylesheet and script tags. _Requirements: 1.1, 1.2, 8.3_
  - [x] 1.1 Write semantic HTML structure for all four widgets with stable element ids and form controls (task input, quick link name and URL inputs, timer start/stop/reset buttons). _Requirements: 1.1, 4.2, 5.1, 6.3_
  - [x] 1.2 Create empty `css/styles.css` and `js/app.js` with the file-layout section comments from the design. _Requirements: 1.1, 8.3_
- [x] 2. Implement styling in `css/styles.css`: system font stack, CSS Grid page layout with one responsive breakpoint, card styling for the three widgets, completed-task strikethrough/dim state, timer completion flash animation, and empty-state presentation. _Requirements: 3.2, 4.5, 5.6, 8.1, 8.3_
- [x] 3. Implement `Store` persistence layer in `js/app.js`: key constants (`dashboard.tasks`, `dashboard.quickLinks`), `load` with try/catch JSON parsing returning `null` on corrupt data, and `save` with soft-fail serialization plus `console.warn`. _Requirements: 2.4, 2.5_
- [x] 4. Implement Greeting widget in `js/app.js`: clock/date rendering with `toLocaleDateString`, one-second interval, time-of-day segment function (morning/afternoon/evening/night boundaries from the design), and live greeting updates on each tick. _Requirements: 3.1, 3.2, 3.3, 3.4_
- [x] 5. Implement Focus Timer widget in `js/app.js`: 25-minute `DURATION_MS` constant, `endsAt`-based countdown with 250 ms interval, start/stop/reset handlers, `MM:SS` rendering, and zero-clamp completion path with flash cue and `document.title` change. _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
- [x] 6. Implement To-Do List widget in `js/app.js`: task model hydration from `Store.load` with empty-array fallback, add/toggle/edit/delete mutations that persist before render, whitespace-only submission rejection, and inline edit flow with save/cancel. _Requirements: 2.1, 2.3, 2.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
- [x] 7. Implement Quick Links widget in `js/app.js`: model hydration, add form with trimmed name and normalized URL (`https://` prefix for bare domains), `URL`-constructor validation rejecting empty and non-http(s) schemes, button rendering with `target="_blank"` and `rel="noopener noreferrer"`, and remove control persisting deletions. _Requirements: 2.2, 2.3, 6.1, 6.2, 6.3, 6.4, 6.5_
- [x] 8. Implement `init()` on `DOMContentLoaded` in `js/app.js`: hydrate and render tasks and links, start clock, reset timer display, and bind all event listeners. _Requirements: 2.3, 2.4, 3.1, 4.1_
- [x] 9. Final integration pass in code: add the `crypto.randomUUID()` id helper with timestamp-plus-random fallback for older Safari, wire every form `submit` handler with `preventDefault`, and confirm each widget's persisted keys and rendering paths match the design's data models. _Requirements: 2.1, 2.2, 5.1, 6.3, 7.1_
  - [x] 9.1 Defect-fix sweep: open `index.html` from the filesystem, exercise add/toggle/edit/delete, quick link add/remove, timer start/stop/reset, and reload round trips, and correct any defects found in `js/app.js` or `css/styles.css`. _Requirements: 1.2, 2.3, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4_
  - [x] 9.2 Resilience hardening in code: corrupt the stored `dashboard.tasks` value in devtools, reload, and adjust `Store.load` fallbacks so the widget renders a clean empty state; verify no console errors remain. _Requirements: 2.4, 2.5, 8.1, 8.2_
- [ ] 10. Add interactivity settings: persisted light/dark theme, configurable focus-timer duration, and persisted task sort ordering, each hydrated with defensive defaults. _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4_
  - [-] 10.1 Implement theme support: add CSS custom-property light and dark palettes switched by a `data-theme` attribute on `<html>`, refactor existing color usages in `css/styles.css` onto the tokens, add the header toggle button (`#theme-toggle`) to `index.html`, and add a `Settings`/theme section in `js/app.js` that applies the stored theme, falls back to `prefers-color-scheme`, persists toggles to `dashboard.theme`, and applies them instantly without reload. _Requirements: 8.3, 9.1, 9.2, 9.3, 9.4, 9.5_
  - [-] 10.2 Implement configurable focus duration: add a minutes control (`#timer-duration`) to the timer card in `index.html`, replace the hard-coded duration constant with hydrated `durationMs` state in `js/app.js` (clamped integer 1–120, default 25, persisted to `dashboard.timerDuration`), repaint the idle display and restore the chosen duration on reset, and defer duration changes while a countdown is running. _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 4.1_
  - [ ] 10.3 Implement task sorting: add a sort control (`#task-sort`) with modes oldest-first, newest-first, A–Z, and completed-last to the To-Do card in `index.html`, store the selected mode under `dashboard.taskSort` with an added-order fallback, and apply the comparator to a copy of `tasks` inside `Todos.render()` so mutation and persistence paths remain untouched. _Requirements: 11.1, 11.2, 11.3, 11.4, 2.1_
  - [~] 10.4 Verification sweep for the new settings: confirm theme persistence and OS-preference default, duration clamping and running-session deferral, sort re-render correctness with mixed completed tasks plus unchanged persisted task order, and corrupt-settings fallbacks, correcting any defects found. _Requirements: 9.3, 9.4, 9.5, 10.4, 10.5, 11.3, 11.4_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3", "4", "5"] },
    { "id": 3, "tasks": ["6", "7"] },
    { "id": 4, "tasks": ["8"] },
    { "id": 5, "tasks": ["9.1", "9.2"] },
    { "id": 6, "tasks": ["10.1", "10.2", "10.3"] },
    { "id": 7, "tasks": ["10.4"] }
  ]
}
```