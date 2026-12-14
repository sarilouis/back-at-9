# Pillowtab feature inventory

This is a precise description of what Pillowtab 3.0.0 does, written from the code on `main`. It's the baseline for deciding what to build or improve next. Where the code's behaviour is surprising or looks like a bug, that's called out in place and collected again under [Gaps and ideas](#gaps-and-ideas).

Main files: `scripts/common.js` (storage, snooze choices and times, waking, helpers), `scripts/background.js` (alarms, right-click menu, keyboard commands, notifications), `scripts/popup.js`, `scripts/nap_room.js`, `scripts/settings.js`, `scripts/rise.js`.

Contents:

1. [Words used here](#words-used-here)
2. [The popup](#the-popup)
3. [Snooze options and how their times are calculated](#snooze-options-and-how-their-times-are-calculated)
4. [Choose your own time](#choose-your-own-time)
5. [Repeating snoozes](#repeating-snoozes)
6. [What can and can't be snoozed](#what-can-and-cant-be-snoozed)
7. [This tab, window and selected tabs](#this-tab-window-and-selected-tabs)
8. [Right-click menu](#right-click-menu)
9. [Keyboard shortcuts](#keyboard-shortcuts)
10. [The nap room](#the-nap-room)
11. [Address bar search](#address-bar-search)
12. [Waking up](#waking-up)
13. [Rise and shine page](#rise-and-shine-page)
14. [Notifications and the chime](#notifications-and-the-chime)
15. [Toolbar badge](#toolbar-badge)
16. [Settings](#settings)
17. [Import and export](#import-and-export)
18. [Themes and display](#themes-and-display)
19. [Permissions](#permissions)
20. [Data and privacy](#data-and-privacy)
21. [Browser differences](#browser-differences)
22. [Gaps and ideas](#gaps-and-ideas)

## Words used here

- **Entry**: one item in Pillowtab's list. It's either a single **tab**, a **window** (several tabs snoozed together) or a **selection** (several selected tabs snoozed together). The nap room shows one row per entry; the badge counts entries, not tabs.
- **Sleeping**: snoozed and not yet woken. **Woken** (or "in history"): already opened again, or removed by hand.
- **Morning** and **evening**: the two times set in Settings (9:00 AM and 6:00 PM by default).
- **Time modifier**: the Morning / Evening / Current Time choice attached to Saturday, Next Monday, Next Week and Next Month.

## The popup

Clicking the toolbar icon opens the popup (`html/popup.html`). It has three parts.

**Snooze what?** Three targets: **This Tab**, **Window** and **Selected**. A fourth target, "Group", exists in the HTML but is always hidden. Each target is enabled only when it makes sense (see [This tab, window and selected tabs](#this-tab-window-and-selected-tabs)). The default target is:

1. **Selected**, if more than one snoozable tab is selected (highlighted) and the active tab is one of them;
2. otherwise **This Tab**, if the active tab can be snoozed;
3. otherwise **Window**, if the window has something snoozable.

If none apply, every option is greyed out and the preview says "Can't snooze this tab". Beside the targets, a preview shows what will be snoozed: the tab's title and icon, or "N tabs from M different websites" (or "N selected tabs from …").

**When?** Up to ten options numbered 1 to 9 and 0 (the ten built-in ones below unless you've changed them in [Settings › Snooze options](#your-own-snooze-options)), then **Choose your own time** and the **Repeat ?** checkbox. Each preset shows the date and time it will wake. Options whose time has already passed today ("This Morning" after the morning time, "This Evening" after the evening time) are greyed out. Saturday, Next Monday, Next Week and Next Month each have a small Morning / Evening / Current Time drop-down; changing it updates the time shown and is saved immediately, and the same choice is used by the right-click menu and keyboard shortcuts.

**Footer.** The Pillowtab logo, a **See Sleeping Tabs** link to the nap room with "Tabs waking up today - N" underneath (only when N > 0), a keyboard icon (hover or focus it to show the popup's key bindings), and a settings icon.

**After choosing a time**, the popup plays a short fill animation ("Snoozing tab", "Snoozing window", "Snoozing selection") and the snoozed tab, tabs or window close after the **Close popup automatically after** delay (1 second by default). The entry is saved before the animation starts.

**Keys inside the popup** (no setup needed):

| Key | Action |
|---|---|
| 1 to 9 | Focus option 1 to 9 |
| 0 | Focus the tenth option (Next Month unless you've changed them), if there are ten |
| Enter or Space | Snooze with the focused option, or with the option under the mouse pointer |
| Up / Down | On Saturday, Next Monday, Next Week or Next Month: change Morning / Evening / Current Time |
| C | Open "Choose your own time"; press again to close it |
| T / W / S | Switch to This Tab / Window / Selected |
| R | Toggle Repeat |

In Firefox the popup closes itself when you switch tabs.

## Snooze options and how their times are calculated

All times are in the computer's local time zone. "Today", "tomorrow" and weekdays are calendar days, not 24-hour periods. Weeks are counted from **Sunday** here, whatever the "Week Starts on" setting says (that setting only affects the date pickers; see [Settings](#settings)).

| # | Option (popup label) | Wakes at |
|---|---|---|
| 1 | **On Next Startup** | The next time the browser starts (see [Startup snoozes](#startup-snoozes)). Shown in the nap room as "Next Chrome Launch" (or Edge / Firefox). |
| 2 | **In One Hour** | Exactly one hour from now. |
| 3 | **This Morning** | Today at the morning time. Disabled once that time has passed. |
| 4 | **This Evening** | Today at the evening time. Disabled once that time has passed. The label depends on the evening time: "This Afternoon" if it's 4 PM or earlier, "Tonight" if it's 8 PM or later, otherwise "This Evening". |
| 5 | **Tomorrow Morning** | Tomorrow at the morning time. |
| 6 | **Tomorrow Evening** | Tomorrow at the evening time ("Tomorrow Afternoon" / "Tomorrow Night" with the same rule as above). |
| 7 | **Saturday** | The coming Saturday, plus the time modifier. On a Saturday, it means **next** Saturday (a week away), not today. |
| 8 | **Next Monday** | Tomorrow if today is Sunday; otherwise the Monday of next week (so on a Monday, 7 days later). Plus the time modifier. |
| 9 | **Next Week** | Seven days from today, plus the time modifier. |
| 0 | **Next Month** | The same day next month, plus the time modifier. If next month is shorter, it's clamped to its last day (31 January becomes 28 or 29 February). |

**Time modifier** (Saturday, Next Monday, Next Week, Next Month): **Morning** = the morning time, **Evening** = the evening time, **Current Time** = the hour and minute it is now. The default is Morning for all four. It's stored once (`popup` setting) and shared by the popup, the right-click menu, keyboard shortcuts and Settings.

Morning and evening are read when the option is chosen, and set as a clock time on that day, so they stay correct on days when daylight saving time starts or ends. A one-off snooze stores a fixed time, so changing the morning or evening setting later doesn't move tabs that are already sleeping.

### Your own snooze options

**Settings › Snooze options** changes the list above. It lists every option in popup order, with its number key:

- **Move** any option up or down with the arrows. The numbers follow the order of the options that are shown: 1 to 9, then 0 for the tenth.
- **Hide** any option, built-in or custom, and **show** it again. The popup has room for ten, so showing an eleventh asks you to hide one first. A hidden option leaves the popup only: it can still be ticked for the right-click menu, and its keyboard shortcut still works.
- **Add** a custom option, and **edit** or **delete** it later. Built-in options can't be renamed or deleted.
- **Reset to the original ten** puts back the ten built-in options in their order and deletes the custom ones, after asking.

A custom option is one of two kinds:

| Kind | Settings | Wakes at | Automatic label | With Repeat |
|---|---|---|---|---|
| **Delay** | 1 to 999 minutes, hours, days, weeks or months | That long after the moment you choose it. Months are calendar months (31 January + 1 month = 28 or 29 February). | "In 3 hours" | Greyed out: a delay can't repeat |
| **Day and time** | A weekday, and the morning time, the evening time or a set time | The next time that weekday and time come round: today if it's that day and the time is still ahead, otherwise up to a week away | "Friday afternoon" (morning before 12, afternoon before 5 PM, evening before 9 PM, then night) | "Every Friday afternoon": a weekly repeat on that day at that time |

The label box can be left empty to use the automatic label, or filled in (up to 40 characters) to call it anything, for example "Payday". A custom option uses the "In One Hour" icon (delay) or the "Saturday" icon (day and time) in the popup, and has no Morning / Evening drop-down. Morning and evening times are read when the option is chosen, as for the built-in ones.

Options are stored as `snoozeOptions` in the settings: `{id}` or `{id, hidden: true}` for built-in options, and `{id: "custom-…", label, hidden, custom: {kind: "delay", amount, unit} | {kind: "day", weekday: 0–6, time: "morning" | "evening" | [hour, minute]}}` for custom ones. A built-in option missing from the list is added at the end; entries that don't make sense are ignored. Export and import carry them with the other settings.

## Choose your own time

"Choose your own time" opens a date and time picker over the options.

- **Date**: a calendar starting today; past days can't be picked. Its first day of the week follows the "Week Starts on" setting.
- **Time**: hours and minutes (1-minute steps), 12- or 24-hour depending on the Time Format setting.
- **Quick actions**: +5 mins, +1 hour, +1 day, −5 mins, −1 hour, −1 day (minute steps roll the date over at midnight; an action is disabled if it would land in the past), and **Reset** (back to now).
- If the chosen date and time fall in the past, the picker resets to now. The **snooze** button is enabled only when the time is in the future.
- Close the picker with × or the C key.

## Repeating snoozes

Tick **Repeat ?** in the popup (or press R) and the options change to repeating versions. A repeating entry wakes on schedule, then goes back to sleep until its next time, forever, until you pause it, delete it or change it to a one-off time in the nap room. Every wake opens the page(s) again, even if they're still open from the last time.

| Option with Repeat on | Type | Schedule |
|---|---|---|
| 1. Every Browser Startup | `startup` | Every time the browser starts |
| 2. Every hour | `hourly` | Every hour at the current minute (for example at :37 past each hour). The first wake is the next time the clock reaches that minute, about an hour from now. |
| 3. This Morning | – | Not available with Repeat |
| 4. Everyday, Now | `daily` | Every day at the current time, starting tomorrow |
| 5. Every Morning | `daily_morning` | Every day at the morning time, starting today if it hasn't passed yet |
| 6. Every Evening | `daily_evening` | Every day at the evening time, starting today if it hasn't passed yet. Labelled "Every Afternoon" or "Every Night" with the same rule as option 4. |
| 7. Every Saturday | `weekends` | Saturdays at the time given by the time modifier |
| 8. Every Monday | `mondays` | Mondays at the modifier time |
| 9. Every *today's weekday* | `weekly` | Every week on today's weekday at the modifier time; the first wake is today if that time is still ahead, otherwise next week |
| 0. Every Month | `monthly` | Every month on today's date at the modifier time |
| Choose a custom interval | `custom` | See below |

Unlike one-off snoozes, **Every Morning** and **Every Evening** read the morning or evening setting each time they work out their next wake, so changing the setting moves them from their next wake onwards. The other types store their hour and minute when created.

**Custom interval** opens a form with:

- **Weekly**: pick one or more weekdays (listed from the "Week Starts on" day).
- **Monthly**: pick one or more dates from 1 to 31 on a calendar (click, or drag across dates to select several).
- **Time** with quick actions **Morning**, **Now**, **Evening** and **Reset**.
- A **Next Wakeup** preview; the snooze button is enabled once at least one day or date is chosen.

A monthly date the month doesn't have (the 29th to 31st) means that month's last day. So "the 31st" wakes on 30 April and 28 February, and "the 15th and the 31st" wakes on 15 and 30 April.

How the next wake is found (`calculateNextSnoozeTime` in `common.js`): for weekly and monthly types it lists the chosen days in this and the next week or month at the chosen time and takes the earliest one still in the future. After a repeating entry wakes, its next time is calculated from the moment it woke.

**Pausing**: in the nap room a repeating entry's menu has **Pause Wakeups** / **Resume Wakeups**. A paused entry shows "Paused" and is skipped when scheduling. Resuming calculates the next wake from now, so missed wakes aren't made up.

**Private windows**: a repeating tab, window or selection snoozed in a private window reopens in a private window each time.

## What can and can't be snoozed

A tab can be snoozed when its address starts with one of these (`isValid` in `common.js`):

- `http:`, `https:`, `ftp:`
- extension pages: `chrome-extension:`, `moz-extension:`, `web-extension:`, `extension:`
- `read:` (Edge's reader view) and `about:reader` (Firefox's reader view; Pillowtab reopens the original page, not the reader view)
- in **Chrome and Edge only**: `file:` (local files), the browser's own pages (`chrome:`, `edge:`, and `brave:`, `vivaldi:`, `opera:` in those browsers: settings, history, downloads, extensions and so on) and `view-source:` pages. Firefox doesn't let extensions open local files or its `about:` pages.

Everything else is refused, including empty new tab pages (`chrome://newtab`, `edge://newtab`, there's nothing to save), Firefox's `about:` pages, `data:`, `blob:` and `javascript:` addresses.

Separately, the popup and window snoozing skip tabs whose **title** is "New Tab" or "Start Page", or is one of Pillowtab's own pages (nap room, settings, rise and shine). This is a title check, so an ordinary website titled exactly "New Tab" is skipped too.

It isn't clear from the code whether a woken `read:` (Edge reader view) address reopens correctly; Pillowtab doesn't convert it back to the original page as it does for Firefox's reader view.

What's saved for each tab: title (or `host/path` if the tab has no title), address, and whether it was pinned. Each entry also records whether it was snoozed from a private window, and reopens in one. Scroll position, form contents, history (back/forward), tab groups, tab position and container tabs aren't saved.

## This tab, window and selected tabs

**This Tab**: snoozes the active tab, then closes it. Enabled only if the active tab can be snoozed.

**Window**: snoozes every snoozable tab in the current window (skipping the ones above), keeping their order, then closes the tabs it snoozed. Tabs it couldn't snooze stay open, and the window closes only if every tab in it was snoozed. Enabled when the window has at least two snoozable tabs, or one snoozable tab that isn't the active tab. If only one tab qualifies, it's saved as a single-tab entry. The entry is titled "N tabs from M different websites"; it's marked private if any of its tabs was private.

**Selected**: snoozes the selected (highlighted, using Ctrl/Shift-click on tabs) snoozable tabs as one entry titled "N selected tabs from …", then closes them. Selected tabs that couldn't be snoozed stay open. Enabled only when the active tab is part of a selection of at least two snoozable tabs.

How they come back:

| Entry | Reopens |
|---|---|
| Tab | In the background (not focused) in the focused normal window, pinned if it was. If no normal window is open, in a new window with just that tab. If it was private: in an open private window, or a new private window with just that tab. |
| Selection | As background tabs in the focused normal window (or private window, if it was private). With no such window open, in a new window with just those tabs. |
| Window | In a new window that starts with the [rise and shine page](#rise-and-shine-page), followed by the tabs, and the window is focused. If the focused normal window contains nothing but new-tab / Pillowtab pages, the tabs open there instead. A window snoozed from a private window comes back as a new private window with just its tabs, without the rise and shine page (Chrome and Edge don't open extension pages in private windows). |

Anything snoozed from a private window reopens in a private window, and anything else in a normal window, even when a private window is in front. If Pillowtab is no longer allowed in private windows when it wakes, it reopens in a normal window. Snoozing in a private window requires allowing Pillowtab in private windows (Chrome/Edge: "Allow in Incognito/InPrivate"; Firefox: "Run in Private Windows").

## Right-click menu

Right-clicking a **link** shows Pillowtab's options for that link. Right-clicking anywhere else on a **page** (not on a link, selected text or an image) shows them for the page itself. In **Firefox**, right-clicking a **tab** on the tab strip shows them too.

- With **one** option chosen in Settings, the menu shows a single item, for example "Snooze in one hour".
- With **several**, it shows a **Snooze** submenu: "till next startup", "for an hour", "till this morning", "till this evening", "till tomorrow morning", "till tomorrow evening", "till the weekend", "till next Monday", "for a week", "for a month". Custom options can be ticked too, and show as "for 3 hours" (delay) or "till Friday afternoon" (day and time, with its label).
- Deleting a custom option takes it off the menu.
- Default options: next startup, in an hour, this evening, tomorrow morning, the weekend.
- Firefox shows each option's icon and greys out options whose time has passed. Chrome and Edge always show all options; choosing one that has passed shows a "Can't snooze that :( / The time you have selected is invalid." notification.

Snoozing a **link** saves the link's address with the link text as its title (or the selected text if there's no link text) and leaves the current page open; it doesn't need the link to be open. Snoozing a **page**, or a **tab** (Firefox), saves that tab's address, title and pinned state, then closes the tab. A link, page or tab snoozed from a private window reopens in a private window. A "A new tab is now napping :)" notification confirms when it will wake. A link that can't be snoozed gives "Can't snooze that :( / The link you are trying to snooze is invalid."

Right-click snoozes are always one-off, never repeating.

## Keyboard shortcuts

The manifest defines these commands. **None has a key assigned by default**; set them on `chrome://extensions/shortcuts` (Chrome), `edge://extensions/shortcuts` (Edge) or about:addons › gear icon › Manage Extension Shortcuts (Firefox). Settings › Custom Keyboard Shortcuts links to the right page and lists the shortcuts currently set.

| Command | Description in the browser |
|---|---|
| `_execute_action` | Open the Pillowtab popup |
| `nap-room` | Show me my sleeping tabs |
| `startup` | Snooze until the next time you launch your browser |
| `in-an-hour` | Snooze for an hour |
| `today-morning` | Snooze till today morning |
| `today-evening` | Snooze till today evening |
| `tom-morning` | Snooze till tomorrow morning |
| `tom-evening` | Snooze till tomorrow evening |
| `weekend` | Snooze till this Saturday |
| `monday` | Snooze till next Monday |
| `week` | Snooze till one week from now |
| `month` | Snooze till one month from now |
| `custom-1` to `custom-5` | Snooze with custom option 1 to 5 |

`custom-1` is the first custom option in the order Settings › Snooze options lists them (hidden ones included), `custom-2` the second, and so on; moving custom options changes which shortcut snoozes with which. Settings › Custom Keyboard Shortcuts shows the option each one uses. With no such custom option, the shortcut shows "There's no custom option N" instead.

Snooze commands work like the right-click menu on the **active tab**: same times (with the time modifier), same notifications, same "Can't snooze that" checks, private windows remembered, and the tab closes. They always snooze a single tab, never a window or selection, and never repeat. `nap-room` opens or reuses the nap room tab.

## The nap room

The nap room (`html/nap-room.html`) lists every entry. Open it from the popup ("See Sleeping Tabs"), the nap room button on the Settings and rise and shine pages, the `nap-room` shortcut, or by clicking a notification.

**Groups**, in this order (empty groups are hidden):

| Group | Contains |
|---|---|
| Recurring | Repeating entries (including paused ones) |
| Next Startup | One-off startup snoozes |
| Today | Waking today, plus any overdue entry that hasn't woken yet (for example while offline) |
| Tomorrow | Waking tomorrow |
| This Week | Waking later this week (Sunday-to-Saturday) |
| Next Week | Waking next week |
| Later | Waking more than 7 days from now |
| History | Woken or removed entries, newest first |

Sleeping entries are sorted by wake time. Each group header can be collapsed; collapsed groups are remembered (`napCollapsed` setting). Groups with two or more entries have **wake up all** (or **clear history** for History).

Dates are compared as whole dates, so the groups and the wake-up labels ("Today @ …", "Tomorrow @ …", "Friday @ …") also work across New Year.

**Each sleeping entry** shows its icon, title (a link: clicking it opens the page in a new tab without waking the entry), "Started napping at …" (or "Last modified at …"), and when it wakes ("Waking up …" or "Next Wake Up …" for repeating entries; hover for the exact time). Window and selection entries expand to list their tabs, each a link. Buttons:

- **Sun (wake now)**: opens the entry now, without a notification. A one-off entry moves to History; a repeating entry opens but keeps its next scheduled wake.
- **Menu**:
  - **Edit Snooze Time**: opens the popup's options in a dialog ("Edit What?"). Pick any option, a custom time, or a repeating schedule; you can also turn a repeating entry into a one-off one, or the other way round. What's snoozed can't be changed.
  - **Duplicate & Change Time**: the same dialog ("Duplicate What?"), but it saves a copy with the new time and keeps the original.
  - **Pause Wakeups / Resume Wakeups**: repeating entries only (see [Repeating snoozes](#repeating-snoozes)).
- **× (remove)**: stops the entry from waking and moves it to History as "Deleted on …". It isn't erased yet.

**Each History entry** shows "Woke up on …", "Woke up manually on …" (woken before its time) or "Deleted on …", and has:

- **Snooze again** (Pillowtab icon): the Edit Snooze Time dialog; the entry goes back to sleep with the new time.
- **×**: erases the entry permanently (no confirmation for one; **clear history** asks first when removing several).

History entries are erased automatically after the **Remove tabs in Pillowtab history after** setting (1 month by default). The page says "Tabs in your Pillowtab history are removed N days after they wake up" with a link to that setting, or "kept until you remove them" when it's set to Never.

**Search** (shown when there are at least two entries) filters as you type, from the first letter, after a short pause in typing, and shows "Showing X out of Y items". Each word can appear anywhere and in any order, so "pillowtab github" finds "GitHub - sarilouis/pillowtab". Every word has to be found in at least one of:

- the title or address, including the tabs inside windows and selections (part of a word is enough);
- these whole words:
  - state: "snoozed", "sleeping", "asleep", "napping"; "recurring", "repeating", "repeat", "every"; "paused"; "startup", "start", "launch" (or "next startup"); "history", "woke", "awake", "manually", "deleted", "removed"; "window", "selection";
  - relative dates of the wake, creation and modification times: "today", "tomorrow", "yesterday", "this week", "next week", "last week", "later";
  - the weekday and month of the wake (or woken) and creation dates, for example "friday" or "december".

Dates only count as whole words, so typing "fri" or "pm" searches titles and addresses only. Matching words are highlighted in the titles. In a window or selection where some tabs match, the entry opens and lists only those tabs.

**Filters**, under the search box: **Sleeping**, **Repeating**, **Windows** (windows and selections) and **History**. Click one to show only those entries, click it again to show everything; one at a time. **Clicking a site's icon** (on an entry, or on a tab inside a window) shows everything from that site, including windows with a tab from it, which open to list just those tabs; the site appears as a button with ×, and clicking it, or the icon again, removes it. `www.` is ignored, so www.github.com and github.com are the same site. Filters combine with the search words and with each other, and the count shows how many entries are left. Escape in an empty search box clears the filters.

Search keys:

| Key | Action |
|---|---|
| / or Ctrl+F | Jump to the search box (Ctrl+F only when the search box is shown; otherwise the browser's own find opens) |
| Down / Up | From the search box, move through the results: entry titles, and the matching tabs inside windows. Up from the first result goes back to the search box. |
| Enter | In the search box, go to the first result. On a result: open the page in a new tab without waking the entry, or expand or collapse a window. |
| Escape | Clear the search words; press again to clear the filters |

"wake up all" and "clear history" act only on the entries the search shows.

**Other details**: with no entries at all, the page shows first-run instructions (find and pin the toolbar icon). With entries but nothing matching, an animated alarm clock and "No tabs found :(". After an update, the nap room shows "Pillowtab has been updated to vX 🎉" with a changelog link, once. The page updates live when entries change, including a repeating entry's next wake-up time after it wakes.

When there are tabs, the nap room also says "Tabs wake up at their time, or as soon as your browser is open again."

## Address bar search

Type **zz**, then a space, in the address bar (Chrome, Edge, Firefox) to search Pillowtab without opening the nap room. It uses the [nap room's search](#the-nap-room): words in any order, across titles and addresses, and whole words like "tomorrow" or "recurring".

- Up to 8 suggestions, sleeping entries first (soonest first), then history (most recent first). Each shows the page's title, when it wakes ("wakes Tomorrow @ 9 AM", "paused", or "woke Mon 14 Dec") and its address; a tab inside a snoozed window or selection is suggested on its own, with the window's name. In Chrome and Edge the matching words are highlighted.
- **Choosing a suggestion just opens the page** (in the current tab; Alt+Enter for a new tab). The entry stays snoozed and still wakes at its time, so opening one by mistake loses nothing.
- The first line, **Search Pillowtab for "…"**, opens the nap room with that search filled in.

The keyword is set in the manifest (`omnibox`) and can't be changed in Settings. No extra permission is needed.

## Waking up

### Scheduling

Pillowtab keeps one browser alarm (`wakeUpTabs`). Whenever the list of entries changes, at startup and when an alarm fires, it finds the next sleeping, unpaused entry:

- if it's due within the hour, the alarm is set for its exact time;
- otherwise the alarm is set for one hour from now, to check again;
- if it's already due, it wakes **3 seconds** later (debounced, so several changes in a row wake things once). The list is read again at that moment, so changes made in those 3 seconds aren't lost.

When it wakes, every due entry opens at once: one-off entries move to History, repeating entries get their next time. If nothing is sleeping, the alarm is cleared. While the browser is open, tabs normally wake within a few seconds of their time.

### Startup snoozes

A startup snooze is stored with a wake time 20 years ahead and a startup flag (repeating ones too). When the browser starts, every sleeping startup entry is set to wake now. Installing, updating or reloading Pillowtab doesn't count as a start. Repeating startup entries then go back to sleep until the next start.

### Missed wakes (browser closed, computer asleep)

- **Browser closed**: entries that came due while the browser was closed wake about 3 seconds after it starts.
- **Computer asleep**: alarms fire late. Pillowtab also checks again when the computer becomes active (Chrome and Edge: when the idle state becomes "active"; Firefox: on any idle state change).
- **Offline**: when that wake-from-idle check runs and the browser is offline, Pillowtab waits and retries every minute until it's online, so pages don't open as errors. The regular alarm doesn't wait for a connection.

### Private windows

Tabs, windows and selections snoozed from a private window reopen in a private window. See [This tab, window and selected tabs](#this-tab-window-and-selected-tabs). Pillowtab's own pages (nap room, settings) always open in a normal window.

## Rise and shine page

When a **window** wakes (automatically or with "wake now"), its first tab is Pillowtab's rise and shine page (`html/rise-and-shine.html`). It shows:

- "This window was snoozed at *time on date*";
- "It was scheduled to wake up *N days later*" (or "the next time you opened Chrome/Edge/Firefox"); hover for the exact time;
- the list of the window's tabs with icons. Clicking one switches to that tab and closes the rise and shine page;
- a nap room button.

If the page is opened for an entry that no longer exists, or without one, it closes itself after a second. Selections and single tabs don't get this page.

## Notifications and the chime

The **Notifications** setting has three values: **Yes, with sound** (shows notifications and plays a chime), **Yes** (default) and **No**.

| When | Title | Text | Shown when setting is No? |
|---|---|---|---|
| A tab wakes automatically | A tab woke up! | *title* -- snoozed *2 days ago* | No |
| A window wakes automatically | A window woke up! | This window was put to sleep *…ago* | No |
| A selection wakes automatically | *N* tabs woke up! | These tabs were put to sleep *…ago* | No |
| Snoozed with the right-click menu or a shortcut | A new tab is now napping :) | *title or site* will wake up *Tomorrow @ 9 AM* (in the 12- or 24-hour format from Settings). | No |
| Invalid link or time (right-click, shortcut) | Can't snooze that :( | The link you are trying to snooze is invalid. / The time you have selected is invalid. | **Yes** |
| Pillowtab was updated | Pillowtab has been updated | Click here to see what's new. | **Yes** |

Waking tabs from the nap room, and snoozing from the popup, don't notify.

**Clicking** a wake-up notification focuses the woken tab, or the woken window (switching to its first tab). If it can't be found (already closed), or for any other notification, it opens the nap room.

**The chime** (`sounds/chime.mp3`, two soft bell tones generated by `tools/make_sound.py`) plays with every notification when the setting is "Yes, with sound", including the "napping" and error notifications. In Chrome and Edge it plays from an offscreen document, because a Manifest V3 service worker can't play audio.

## Toolbar badge

The **Show badge on Pillowtab icon** setting: **Waking Up Today** (default) shows the number of sleeping entries due today; **All Snoozed Tabs** shows all sleeping entries (paused and startup entries included); **None** hides it. The badge is blue (`#0072BC`) and hidden when the number is 0. It counts entries, so a snoozed window counts as one. It updates whenever entries or settings change, at browser start, and on every wake-up check (at least once an hour while something is sleeping), so it's also right after a restart and soon after midnight.

## Settings

Open Settings from the popup's gear icon, the nap room's gear icon, or the browser's extension options. Changes save immediately. Defaults come from `DEFAULT_OPTIONS` in `common.js`, applied on install and update without overwriting existing values.

| Setting | Options | Default | Effect |
|---|---|---|---|
| Morning time | 12:00 AM to 11:55 AM in 5-minute steps | 9:00 AM | Used by This Morning, Tomorrow Morning, the Morning modifier and Every Morning |
| Evening time | 12:00 PM to 11:55 PM in 5-minute steps | 6:00 PM | Used by This Evening, Tomorrow Evening, the Evening modifier and Every Evening; also sets the Afternoon / Evening / Night label |
| Time Format | 12 Hour, 24 Hour | 12 Hour | How times are shown, and the time pickers |
| Week Starts on | Sunday … Saturday | Sunday | First day in the custom date picker and order of weekdays in the custom repeat form. It doesn't change "Saturday", "This Week" or the nap room groups. |
| Close popup automatically after | 0 seconds, 1 second, 2 seconds | 1 second | Length of the popup's animation before it closes and the tabs close |
| Extension Theme | Light, Dark, System | Light | See [Themes](#themes-and-display) |
| Notifications | Yes, with sound; Yes; No | Yes | See [Notifications](#notifications-and-the-chime) |
| Show badge on Pillowtab icon | None; Waking Up Today; All Snoozed Tabs | Waking Up Today | See [Badge](#toolbar-badge) |
| Snooze options | Move, hide, add, edit and delete popup options | The ten built-in options in their original order | See [Your own snooze options](#your-own-snooze-options) |
| Snooze tabs using the right-click (context) menu | Checkboxes for the 10 built-in options and any custom ones, plus the Morning / Evening / Current Time choice for Weekend, Next Monday, Next Week, Next Month | Next startup, in one hour, this evening, tomorrow morning, weekend; all modifiers Morning | See [Right-click menu](#right-click-menu). Each tick or untick is saved immediately and the menu is rebuilt; unticking every option removes the menu. In Firefox the description also mentions tabs. |
| Custom Keyboard Shortcuts | – | – | Per-browser instructions and the list of shortcuts currently set |
| Remove tabs in Pillowtab history after | 24, 48, 72 hours; 7, 14 days; 1, 3, 6 months; 1 year; Never | 1 month (30 days) | History retention. Choosing a shorter time asks for confirmation if it would erase entries now. "Never" is stored as 99999 days. |
| Privacy | – | – | Explains where site icons come from |
| Manage Pillowtab Data | Import, Export, Snooze a list of addresses | – | See [Import and export](#import-and-export) |
| Automatic backups | Off, Every day, Every week | Off | See [Automatic backups](#automatic-backups) |
| reset settings to default | – | – | Asks for confirmation, then restores all settings (including collapsed nap room groups, and the snooze options, which deletes custom ones). Snoozed entries aren't touched. |

The **About** section shows the version and links to GitHub, the changelog, bug reports, the privacy policy and the licence, and credits Snoozz.

A **Storage** section (local vs synced storage, with a usage bar) is still in the page but hidden, and its code is disabled. Data is always kept in local storage.

## Import and export

### Export

**Export** opens a dialog to choose what to save:

- **Sleeping tabs** (ticked), **History** (unticked) and **Settings** (ticked), each with its count.
- **Backup file**: `Pillowtab_export_YYYY_MM_DD.json`, which can be imported again. It holds `format: "pillowtab-export"`, a format `version` (1), the Pillowtab version, the export time, the chosen entries and, if ticked, the settings.
- **Readable list**: `Pillowtab_tabs_YYYY_MM_DD.html`, a page of links with each entry's wake time (or when it woke), sleeping entries soonest first, then history newest first. Settings aren't included. It opens in any browser and can be imported back as a list of addresses.

### Import

**Import** (or dropping a file anywhere on the settings page) reads:

- A Pillowtab backup file, the `{tabs, options}` `.txt` files from before 3.1, or an export from older Snoozz versions, which is just a list of entries.
- Anything else is searched for addresses (see [A list of addresses](#a-list-of-addresses)).

A file that is JSON but not one of these, a backup from a newer format version, or a file with no tabs or addresses gets a message saying so; nothing changes.

For a backup, a dialog shows where it's from (export date and Pillowtab version, when the file has them) and what will happen, before anything changes:

- **To add**: entries with an id that isn't here.
- **To update**: an entry that exists here is replaced only if the one here is still sleeping and the imported one is newer: it has woken, or it has a later "last modified" time (or one where the existing has none).
- **Already here**: everything else that exists here; it's left as it is.
- **History older than the history setting** isn't added, as it would be removed again straight away. With "Replace my settings" ticked, the file's history setting is used.
- **Skipped**: entries missing an id, title, address(es), wake time or creation time, and addresses this browser can't open (for example a local file exported from Chrome, imported into Firefox). Tabs of a window that can't be opened are dropped; a window with none left is skipped. If an id appears twice in the file, the later one is used.
- **Overdue** sleeping entries (their wake time has passed; not paused) get a choice: **Wake them in an hour** (default), **Wake them one at a time, every 10 minutes**, or **Open them now**. Overdue repeating entries move to their next time, and "next startup" entries wait for the next startup, without asking.
- **Replace my settings with the ones in this file** (unticked; shown only when the file has settings). Settings the file doesn't have get their default and old formats are converted. Automatic backups stay as they are on this device.

Nothing is deleted. A message then says what happened, for example "*file*: Added 5 tabs, updated 1 and replaced your settings." You can import the same file again straight away.

### A list of addresses

**Snooze a list of addresses** (under Manage Pillowtab Data), or importing a file that isn't a backup, opens a dialog with a text box:

- Addresses are found in plain text (`http`, `https`, `ftp` and `file` addresses, anywhere in the text) or, for a page of links such as a browser's bookmarks export or Pillowtab's readable list, in its links, using each link's text as the title. Other entries get the address as their title. Repeats and addresses this browser can't open are left out.
- **Wake up**: the popup's options, in the order set in [Settings › Snooze options](#your-own-snooze-options), including custom ones and leaving out hidden ones and times that have passed today; Tomorrow Morning is chosen first (or the first option, if it's hidden). Saturday, Next Monday, Next Week and Next Month use the right-click menu's Morning / Evening / Current Time choice. The dialog shows the resulting time.
- **Keep them together and wake them as one window** (for two or more addresses): one window entry instead of one entry per address.

### Automatic backups

**Automatic backups** (Off, Every day, Every week) saves a full backup file (sleeping tabs, history and settings) to `Downloads/Pillowtab backups/Pillowtab_backup_YYYY_MM_DD_HHmm.json`, without asking where.

- Turning it on asks for the `downloads` permission (an optional permission, so installing or updating Pillowtab doesn't ask for it). Saying no leaves backups off. Turning backups off gives the permission back.
- The background checks every hour and makes a backup when the last one is a day or a week old, so a backup that was due while the browser was closed is made soon after it opens. The first one is made about a minute after turning it on.
- Pillowtab keeps its 5 most recent backups: it deletes older files it saved itself (and their entries in the browser's download list). Files that were moved or renamed are left alone.
- The setting shows the time of the last backup and a **Back up now** link.
- The setting belongs to the device: importing settings doesn't change it.

## Themes and display

- **Light** (default), **Dark**, or **System** (follows the system's dark mode when a page opens; it doesn't switch live). Applies to the popup, nap room, settings and rise and shine pages.
- Colours: a gradient from orange `#F3B845` to pink `#DF4E76` across the popup options and nap room headings.
- Text is English only. Dates use English names.
- Site icons: Chrome and Edge use the browser's own icon cache; Firefox uses Google's favicon service; local files get a file icon; unknown icons get a placeholder.
- Pillowtab's pages are keyboard navigable (Tab, Enter, Escape closes dialogs).

## Permissions

| Permission | Browsers | Used for |
|---|---|---|
| `tabs` | all | Read the title and address of tabs to snooze, close them, reopen them |
| `alarms` | all | Wake entries on time; retry while offline |
| `storage` | all | Save entries and settings (local storage) |
| `notifications` | all | Wake-up, napping, error and update notifications |
| `contextMenus` | all | The right-click menu |
| `idle` | all | Check for missed wakes when the computer is used again |
| `favicon` | Chrome, Edge | Site icons from the browser's cache |
| `offscreen` | Chrome, Edge | Play the chime |
| `downloads` (optional) | all | Save [automatic backups](#automatic-backups); asked for only when they're turned on |

`build.py` removes `favicon` and `offscreen` from the Firefox package. There are no host permissions and no content scripts: Pillowtab never reads page contents. `html/settings.html` is listed as web-accessible.

## Data and privacy

- Entries are stored under `snoozed` and settings under `snoozedOptions` in `storage.local`. Nothing is synced between devices.
- No analytics, accounts or servers. The only network request Pillowtab makes itself is for site icons in Firefox: Google's favicon service receives the host name of each snoozed page when it's shown in the nap room or rise and shine page. For a snoozed extension page this host name is that extension's internal ID.
- See [PRIVACY.md](PRIVACY.md).

## Browser differences

| | Chrome / Edge | Firefox |
|---|---|---|
| Background | Manifest V3 service worker (`scripts/service-worker.js`) | Event page scripts (`background.scripts`) |
| Minimum version | Chrome and Edge 116 (`minimum_chrome_version`; the chime uses `runtime.getContexts`) | 140 (`strict_min_version`) |
| Right-click menu | Links and pages; past times shown but refused with a notification; no icons | Links, pages and tabs; past times greyed out; icons |
| Local files (`file:`) | Can be snoozed | Can't |
| Reader view | Edge `read:` addresses accepted (see note above) | `about:reader` reopens the original page |
| Site icons | Browser icon cache | Google favicon service |
| Chime | Offscreen document | Played directly |
| Idle check | When the computer becomes active | On every idle state change |
| Popup | – | Closes when you switch tabs |
| Shortcut settings | Link to `chrome://extensions/shortcuts` (also used in Edge) | Steps for about:addons |
| Browser name in text | "Chrome" or "Edge" | "Firefox" |

**Safari**: the code still has Safari branches (no window or selection snoozing, the popup and nap room ask the background to check for due tabs, shortcuts can't be set), and `docs/safari.md`, `safari.sh` and `instructions_safari.txt` describe building Snoozz for Safari. Pillowtab isn't released for Safari and the Safari build hasn't been tested since the Manifest V3 move; those files still say Snoozz.

See also [compatibility.md](compatibility.md).

## Gaps and ideas

Everything in this section is a **candidate** for the maintainer to decide on, not a plan or a promise.

### Likely bugs

None known.

### Rough edges

- "Week Starts on" doesn't affect "Saturday", "This Week" / "Next Week" grouping or the weekly repeat calculation (Day.js keeps Sunday).
- Changing the morning/evening time doesn't move existing one-off snoozes.
- `ftp:` is accepted but current browsers can't open FTP addresses.
- Shortcuts and the right-click menu only snooze single tabs, never windows or selections, and never repeat.
- The popup's hidden "Group" target and hidden Storage setting are dead UI.
- Safari files and docs still describe Snoozz.
- No automated tests.

### Missing features common in other tab snoozers

- **Sync** between devices (`storage.sync` or an export to a cloud drive). The hidden Storage setting shows it was once planned.
- **More snooze options**: custom options (delays, and a weekday at a time) came in 3.0.0. Still missing: renaming built-in options, "someday" at a random time, "later today", the order of right-click options, and custom options that repeat other than weekly (such as monthly on a date).
- **Edit a snoozed window's tabs**: remove tabs from a window or selection in the nap room, add the current tab to an existing entry from the popup ("Add to…"), and edit titles and addresses. Today you wake the window, change it, snooze it again and delete the old entry. (Snoozz's unfinished Edit details dialog was removed in 3.0.0; it could only rename entries.)
- **Undo** right after snoozing: bring back what was closed and delete the entry. Considered and deferred (December 2026): a mistaken snooze is recovered in a few clicks from the nap room. If it's ever needed, the cheapest useful version is a "Snoozed X · Undo" line in the popup for a few minutes after a snooze.
- **Notification buttons**: "snooze again for 1 hour" on a wake-up notification. Considered and deferred (December 2026); Chrome and Edge only, as Firefox notifications have no buttons.
- **Bulk actions** in the nap room: select several entries to wake, reschedule or delete; sort options; drag to reschedule.
- **Tab groups** (Chrome/Edge): snooze a tab group and restore it with its name and colour; the hidden "Group" target is a starting point.
- **Quiet hours / do not disturb**: hold wakes during set hours or while in full-screen, and deliver them afterwards.
- **Pause all** snoozes (for a holiday).
- **Wake into the same window** the tab came from, or a chosen window.
- **Statistics** kept locally (how many tabs snoozed, most snoozed sites).
- **Localisation** of the interface and date formats.
- Window/selection shortcuts.

