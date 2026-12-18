# Requirements Document

## Introduction

This document specifies the requirements for a To-Do List Life Dashboard: a single-page, client-only web application built with plain HTML, CSS, and vanilla JavaScript. The dashboard provides a time-and-greeting header, a 25-minute focus timer, a full CRUD to-do list, and a quick-links panel of favorite websites. All user data persists in the browser Local Storage API; no backend server and no external frameworks are used. The application additionally supports a persisted light/dark theme, a configurable focus-timer duration, and a persisted task-list sort ordering. The application must run in modern browsers (Chrome, Firefox, Edge, Safari) either as a standalone web page or packaged as a browser extension.

## Glossary

- **Dashboard**: The single HTML page that hosts all widgets described in this document.
- **Widget**: One of the four self-contained UI sections of the Dashboard: Greeting, Focus Timer, To-Do List, or Quick Links.
- **Greeting**: The dashboard section that displays the current time, current date, and a time-of-day greeting message.
- **Focus Timer**: The dashboard section that provides a 25-minute countdown timer with start, stop, and reset controls.
- **To-Do List**: The dashboard section where the user adds, edits, completes, and deletes tasks.
- **Task**: A single to-do entry consisting of at least a text label and a completion state.
- **Quick Links**: The dashboard section that renders buttons which open the user's favorite websites.
- **Quick Link**: A single favorite-website button, consisting of at least a display name and a target URL.
- **Local Storage**: The browser Web Storage API (`window.localStorage`) used to persist tasks, quick links, and user settings on the client.
- **Theme**: The dashboard-wide visual mode (light or dark) applied to every widget.
- **Focus Duration**: The configurable countdown length of the Focus Timer, in whole minutes.
- **Sort Order**: The user-selected ordering applied when rendering the To-Do List.
- **Modern Browser**: A current version of Chrome, Firefox, Edge, or Safari.
- **User**: The person viewing and interacting with the Dashboard in their browser.

## Requirements

### Requirement 1: Technology Stack

**User Story:** As a User, I want the Dashboard built only from HTML, CSS, and vanilla JavaScript files, so that it loads instantly anywhere and requires no framework or server setup.

The Dashboard shall be implemented with HTML for structure, CSS for styling, and vanilla JavaScript for behavior, without any frontend frameworks or backend server.

#### Acceptance Criteria

1.1 THE Dashboard SHALL be implemented as static HTML, a single CSS file inside the `css/` folder, and a single JavaScript file inside the `js/` folder, with no frontend framework (such as React or Vue) and no backend server.

1.2 THE Dashboard SHALL load and fully function when its HTML file is opened directly in a Modern Browser without any build step, package installation, or server runtime.

### Requirement 2: Data Persistence

**User Story:** As a User, I want my tasks and quick links saved in Local Storage, so that my data survives page reloads and browser restarts without any account or server.

The Dashboard shall persist tasks and quick links in Local Storage so user data survives page reloads and browser restarts.

#### Acceptance Criteria

2.1 WHEN the User adds, edits, completes, or deletes a Task, THEN THE Dashboard SHALL save the updated task collection to Local Storage immediately.

2.2 WHEN the User adds or removes a Quick Link, THEN THE Dashboard SHALL save the updated quick link collection to Local Storage immediately.

2.3 WHEN the Dashboard is loaded, THEN THE Dashboard SHALL read the task and quick link collections from Local Storage and render them before or immediately after first paint, so previously saved Tasks and Quick Links are visible without user action.

2.4 IF Local Storage contains no saved data for tasks or quick links, THEN THE Dashboard SHALL render the corresponding widget in an empty but usable state without errors.

2.5 THE Dashboard SHALL store all user data client-side in Local Storage only, with no network requests required for persistence.

### Requirement 3: Greeting Widget

**User Story:** As a User, I want the Dashboard to show the current time, current date, and a fitting greeting, so that opening it orients me at a glance whenever I sit down.

The Dashboard shall display the current time, the current date, and a greeting message appropriate to the time of day.

#### Acceptance Criteria

3.1 THE Dashboard SHALL display the current local time, updating at least once per minute so it never differs from the system clock by more than one minute.

3.2 THE Dashboard SHALL display the current local date in a human-readable format.

3.3 WHEN the local time of day is in a given period, THEN THE Dashboard SHALL display the matching greeting message from the following mapping: morning hours show a morning greeting, afternoon hours show an afternoon greeting, evening hours show an evening greeting, and night hours show a night greeting.

3.4 WHILE the Dashboard remains open across a change of time-of-day period, THEN THE Dashboard SHALL update the displayed greeting to match the new period without requiring a page reload.

### Requirement 4: Focus Timer Widget

**User Story:** As a User, I want a 25-minute focus timer with start, stop, and reset controls, so that I can run focused work sessions while keeping an eye on my tasks.

The Dashboard shall provide a 25-minute countdown focus timer with start, stop, and reset controls.

#### Acceptance Criteria

4.1 THE Focus Timer SHALL initialize with a duration of 25 minutes displayed as a countdown in minutes and seconds.

4.2 WHEN the User activates the start control, THEN THE Focus Timer SHALL begin counting down from its remaining time.

4.3 WHEN the User activates the stop control while the timer is counting down, THEN THE Focus Timer SHALL pause and retain the remaining time so that a subsequent start resumes from that retained time.

4.4 WHEN the User activates the reset control, THEN THE Focus Timer SHALL stop counting and restore the displayed time to 25 minutes.

4.5 WHEN the countdown reaches zero, THEN THE Focus Timer SHALL stop counting, remain at zero, and signal completion to the User through a visible or audible indication on the Dashboard.

4.6 THE Focus Timer SHALL keep its displayed remaining time accurate relative to elapsed wall-clock time while counting down, rather than accumulating drift from repeated timer ticks.

### Requirement 5: To-Do List Widget

**User Story:** As a User, I want to add, edit, complete, and delete tasks in the Dashboard, so that I can track what I need to do each day and have it saved automatically.

The Dashboard shall allow the User to add, edit, complete, and delete tasks, with the task collection persisted in Local Storage.

#### Acceptance Criteria

5.1 WHEN the User submits a non-empty task input, THEN THE To-Do List SHALL add a new uncompleted Task with the submitted text and save the task collection to Local Storage.

5.2 WHEN the User activates a Task's completion control, THEN THE To-Do List SHALL toggle that Task's completion state, visually distinguish completed Tasks from uncompleted Tasks, and save the updated collection to Local Storage.

5.3 WHEN the User activates a Task's edit control and submits new task text, THEN THE To-Do List SHALL replace that Task's text with the new text and save the updated collection to Local Storage.

5.4 WHEN the User activates a Task's delete control, THEN THE To-Do List SHALL remove that Task from the list and from Local Storage.

5.5 IF the User attempts to add a Task consisting only of whitespace or empty text, THEN THE To-Do List SHALL reject the addition without saving or rendering an empty Task.

5.6 WHILE the To-Do List contains Tasks, THEN THE Dashboard SHALL provide visual feedback distinguishing completed Tasks from uncompleted Tasks, such as strikethrough or checked styling.

### Requirement 6: Quick Links Widget

**User Story:** As a User, I want buttons that open my favorite websites in a new tab, so that I can jump to my usual destinations from a single starting point.

The Dashboard shall render buttons that open the user's favorite websites, with the quick link collection persisted in Local Storage.

#### Acceptance Criteria

6.1 THE Quick Links widget SHALL render one button per saved Quick Link, labeled with the Quick Link's display name.

6.2 WHEN the User activates a Quick Link's button, THEN THE Dashboard SHALL open the Quick Link's target URL in a new browser tab.

6.3 WHEN the User submits a new Quick Link consisting of a display name and a target URL, THEN THE Quick Links widget SHALL add and render a button for it and save the collection to Local Storage.

6.4 WHEN the User activates a Quick Link's remove control, THEN THE Quick Links widget SHALL remove that Quick Link from the widget and from Local Storage.

6.5 IF the User submits a Quick Link with an empty display name, an empty target URL, or a target URL that cannot be parsed as a valid absolute or protocol-relative address, THEN THE Quick Links widget SHALL reject the addition without saving it.

### Requirement 7: Browser Compatibility

**User Story:** As a User, I want the Dashboard to work in my browser of choice, whether opened as a local page or installed as a browser extension, so that I am not locked into one environment.

The Dashboard shall function correctly in modern browsers as a standalone web app or browser extension.

#### Acceptance Criteria

7.1 THE Dashboard SHALL function with feature parity in current versions of Chrome, Firefox, Edge, and Safari, using only web APIs supported by all of them.

7.2 THE Dashboard SHALL operate without a backend server and without cross-origin network dependencies, so it can run as a standalone local page or inside a browser extension environment.

### Requirement 8: Simplicity and Performance

**User Story:** As a User, I want the Dashboard to load quickly and respond instantly to every interaction, so that it feels like a native panel rather than a heavy web page.

The Dashboard shall load quickly and respond without noticeable lag.

#### Acceptance Criteria

8.1 THE Dashboard SHALL load all markup, styles, and scripts from local files with no runtime dependency on external content delivery networks, fonts, or frameworks.

8.2 WHEN the User performs any add, edit, complete, delete, or link action, THEN THE Dashboard SHALL update the interface immediately, without full page reloads and without noticeable lag.

8.3 THE Dashboard SHALL present a clean, minimal interface with a clear visual hierarchy and readable typography, with all styling contained in a single CSS file inside the `css/` folder and all behavior in a single JavaScript file inside the `js/` folder.

### Requirement 9: Theme (Light/Dark Mode)

**User Story:** As a User, I want to switch the Dashboard between light and dark appearances, so that it stays comfortable to read in bright and dim environments.

The Dashboard shall offer a light/dark theme toggle that applies immediately and persists across sessions.

#### Acceptance Criteria

9.1 THE Dashboard SHALL provide a theme toggle control in the header, labeled clearly for both themes (for example with visible text or an accessible icon name), that switches between light and dark modes.

9.2 WHEN the User activates the theme toggle, THEN THE Dashboard SHALL apply the selected Theme to all widgets immediately, without a page reload.

9.3 WHEN the User changes the Theme, THEN THE Dashboard SHALL save the selection to Local Storage under the `dashboard.theme` key, and a page reload SHALL restore the saved Theme without user action.

9.4 IF no Theme has been saved, THEN THE Dashboard SHALL initialize its Theme from the browser's preferred color scheme (`prefers-color-scheme`), defaulting to light when that preference is unavailable.

9.5 IF the persisted Theme value is missing, corrupt, or not one of the supported values, THEN THE Dashboard SHALL fall back to the preference-based default from 9.4 without errors.

### Requirement 10: Adjustable Focus Duration

**User Story:** As a User, I want to change the focus timer's duration, so that sessions match my own concentration rhythm instead of a fixed 25 minutes.

The Dashboard shall let the User configure the Focus Timer's countdown duration within a bounded range, persisted across sessions.

#### Acceptance Criteria

10.1 THE Focus Timer card SHALL provide a duration control through which the User can set the countdown length in whole minutes within the range 1 to 120.

10.2 WHEN the Focus Timer is not counting down and the User changes the duration, THEN the displayed countdown SHALL update immediately to the new duration formatted as `MM:SS`.

10.3 WHEN the User activates the reset control, THEN THE Focus Timer SHALL restore the displayed time to the currently configured duration, rather than a fixed 25 minutes.

10.4 WHEN the User changes the duration, THEN the Dashboard SHALL save it to Local Storage under the `dashboard.timerDuration` key, and a page reload SHALL initialize the countdown to the saved duration; missing, corrupt, or out-of-range values SHALL fall back to 25 minutes.

10.5 WHILE the Focus Timer is counting down, THEN a duration change SHALL NOT disturb the active countdown; the new duration SHALL take effect when the timer is next stopped, reset, or completed.

### Requirement 11: Task Sorting

**User Story:** As a User, I want to reorder my task list by different criteria, so that the most relevant tasks are easiest to find.

The Dashboard shall let the User choose a sort ordering for the To-Do List, applied immediately and persisted across sessions, without altering stored task data.

#### Acceptance Criteria

11.1 THE To-Do List card SHALL provide a sort control offering at least these orderings: oldest first (added order), newest first, alphabetical A to Z, and completed last (uncompleted tasks in added order followed by completed tasks).

11.2 WHEN the User selects a different ordering, THEN THE To-Do List SHALL re-render immediately in that ordering, without a page reload.

11.3 THE sort control SHALL be a rendering concern only: applying or changing the ordering SHALL NOT mutate, reorder, or rewrite the persisted task collection, and add, edit, toggle, and delete behavior SHALL continue to work on the same task entries.

11.4 WHEN the User selects an ordering, THEN THE Dashboard SHALL save it to Local Storage under the `dashboard.taskSort` key, and a page reload SHALL render the list in the saved ordering; missing, corrupt, or unsupported values SHALL fall back to oldest first (added order).
