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
11. [Waking up](#waking-up)
12. [Rise and shine page](#rise-and-shine-page)
13. [Notifications and the chime](#notifications-and-the-chime)
14. [Toolbar badge](#toolbar-badge)
15. [Settings](#settings)
16. [Import and export](#import-and-export)
17. [Themes and display](#themes-and-display)
18. [Permissions](#permissions)
19. [Data and privacy](#data-and-privacy)
20. [Browser differences](#browser-differences)
21. [Gaps and ideas](#gaps-and-ideas)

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

**When?** Ten preset options numbered 1 to 9 and 0, then **Choose your own time** and the **Repeat ?** checkbox. Each preset shows the date and time it will wake. Options whose time has already passed today ("This Morning" after the morning time, "This Evening" after the evening time) are greyed out. Saturday, Next Monday, Next Week and Next Month each have a small Morning / Evening / Current Time drop-down; changing it updates the time shown and is saved immediately, and the same choice is used by the right-click menu and keyboard shortcuts.

**Footer.** The Pillowtab logo, a **See Sleeping Tabs** link to the nap room with "Tabs waking up today - N" underneath (only when N > 0), a keyboard icon (hover or focus it to show the popup's key bindings), and a settings icon.

**After choosing a time**, the popup plays a short fill animation ("Snoozing tab", "Snoozing window", "Snoozing selection") and the snoozed tab, tabs or window close after the **Close popup automatically after** delay (1 second by default). The entry is saved before the animation starts.

**Keys inside the popup** (no setup needed):

| Key | Action |
|---|---|
| 1 to 9 | Focus option 1 to 9 |
| 0 | Focus option 0 (Next Month) |
| Enter or Space | Snooze with the focused option |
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
| 7 | **Saturday** | Saturday of the current Sunday-to-Saturday week, plus the time modifier. **On a Saturday this is today**, so with Morning after the morning time (or with Current Time) the time is already in the past: from the popup the tab is snoozed and wakes again within seconds; from the right-click menu or a shortcut you get "Can't snooze that". |
| 8 | **Next Monday** | Tomorrow if today is Sunday; otherwise the Monday of next week (so on a Monday, 7 days later). Plus the time modifier. |
| 9 | **Next Week** | Seven days from today, plus the time modifier. |
| 0 | **Next Month** | The same day next month, plus the time modifier. If next month is shorter, it's clamped to its last day (31 January becomes 28 or 29 February). |

**Time modifier** (Saturday, Next Monday, Next Week, Next Month): **Morning** = the morning time, **Evening** = the evening time, **Current Time** = the hour and minute it is now. The default is Morning for all four. It's stored once (`popup` setting) and shared by the popup, the right-click menu, keyboard shortcuts and Settings.

Morning and evening are read when the option is chosen. A one-off snooze stores a fixed time, so changing the morning or evening setting later doesn't move tabs that are already sleeping (the code has a prompt meant to offer this, but it never appears; see Gaps).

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
| 6. (Every evening) | `daily_evening` | Every day at the evening time, starting today if it hasn't passed yet. The label is wrong: it reads "This Evening" (or "This Afternoon" / "This Night") instead of an "every" label. |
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

Monthly dates a month doesn't have (for example the 31st in April) are skipped that month. If a month has **none** of the chosen dates, the entry wakes on that month's last day instead.

How the next wake is found (`calculateNextSnoozeTime` in `common.js`): for weekly and monthly types it lists the chosen days in this and the next week or month at the chosen time and takes the earliest one still in the future. After a repeating entry wakes, its next time is calculated from the moment it woke.

**Pausing**: in the nap room a repeating entry's menu has **Pause Wakeups** / **Resume Wakeups**. A paused entry shows "Paused" and is skipped when scheduling. Resuming calculates the next wake from now, so missed wakes aren't made up.

**Limits**: repeating snoozes made in a private window don't remember that they were private, so they reopen in a normal window.

## What can and can't be snoozed

A tab can be snoozed when its address starts with one of these (`isValid` in `common.js`):

- `http:`, `https:`, `ftp:`
- extension pages: `chrome-extension:`, `moz-extension:`, `web-extension:`, `extension:`
- `read:` (Edge's reader view) and `about:reader` (Firefox's reader view; Pillowtab reopens the original page, not the reader view)
- `file:` (local files), in **Chrome and Edge only**: Firefox doesn't let extensions open local files

Everything else is refused, including browser pages (`chrome://`, `edge://`, `about:`), `view-source:`, `data:`, `blob:` and `javascript:` addresses.

Separately, the popup and window snoozing skip tabs whose **title** is "New Tab" or "Start Page", or is one of Pillowtab's own pages (nap room, settings, rise and shine). This is a title check, so an ordinary website titled exactly "New Tab" is skipped too.

It isn't clear from the code whether a woken `read:` (Edge reader view) address reopens correctly; Pillowtab doesn't convert it back to the original page as it does for Firefox's reader view.

What's saved for each tab: title (or `host/path` if the tab has no title), address, and whether it was pinned. Single tabs also remember whether they were in a private window. Scroll position, form contents, history (back/forward), tab groups, tab position and container tabs aren't saved.

## This tab, window and selected tabs

**This Tab**: snoozes the active tab, then closes it. Enabled only if the active tab can be snoozed.

**Window**: snoozes every snoozable tab in the current window (skipping the ones above), keeping their order, then **closes the whole window, including tabs that couldn't be snoozed** (those are lost). Enabled when the window has at least two snoozable tabs, or one snoozable tab that isn't the active tab. If only one tab qualifies, it's saved as a single-tab entry but the window is still closed. The entry is titled "N tabs from M different websites"; it's marked private if any of its tabs was private.

**Selected**: snoozes the selected (highlighted, using Ctrl/Shift-click on tabs) snoozable tabs as one entry titled "N selected tabs from …", then closes all selected tabs. Enabled only when the active tab is part of a selection of at least two snoozable tabs.

How they come back:

| Entry | Reopens |
|---|---|
| Tab | In the background (not focused) in the current window, pinned if it was. If no normal window is open, in a new window. If it was private: in an open private window, or a new one. |
| Selection | As background tabs in the current window (a new window only if no window is open). |
| Window | In a new window that starts with the [rise and shine page](#rise-and-shine-page), followed by the tabs, and the window is focused. If the current window contains nothing but new-tab / Pillowtab pages, the tabs open there instead. |

Private windows and selections: only single tabs remember privacy reliably. A window or selection snoozed from a private window is reopened in a normal window, unless no window at all is open when a selection wakes. Snoozing in a private window requires allowing Pillowtab in private windows (Chrome/Edge: "Allow in Incognito/InPrivate"; Firefox: "Run in Private Windows").

## Right-click menu

Right-clicking a **link** shows Pillowtab's options; in **Firefox**, right-clicking a **tab** on the tab strip shows them too. There's no option on the page itself.

- With **one** option chosen in Settings, the menu shows a single item, for example "Snooze in one hour".
- With **several**, it shows a **Snooze** submenu: "till next startup", "for an hour", "till this morning", "till this evening", "till tomorrow morning", "till tomorrow evening", "till the weekend", "till next Monday", "for a week", "for a month".
- Default options: next startup, in an hour, this evening, tomorrow morning, the weekend.
- Firefox shows each option's icon and greys out options whose time has passed. Chrome and Edge always show all options; choosing one that has passed shows a "Can't snooze that :( / The time you have selected is invalid." notification.

Snoozing a **link** saves the link's address with the link text as its title (or the selected text if there's no link text) and leaves the current page open; it doesn't need the link to be open. Snoozing a **tab** (Firefox) closes that tab. A "A new tab is now napping :)" notification confirms when it will wake. A link that can't be snoozed gives "Can't snooze that :( / The link you are trying to snooze is invalid."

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

Snooze commands work like the right-click menu on the **active tab**: same times (with the time modifier), same notifications, same "Can't snooze that" checks, and the tab closes. They always snooze a single tab, never a window or selection, and never repeat. `nap-room` opens or reuses the nap room tab.

## The nap room

The nap room (`html/nap-room.html`) lists every entry. Open it from the popup ("See Sleeping Tabs"), the nap room button on the Settings and rise and shine pages, the `nap-room` shortcut, or by clicking a notification.

**Groups**, in this order (empty groups are hidden):

| Group | Contains |
|---|---|
| Recurring | Repeating entries (including paused ones) |
| Next Startup | One-off startup snoozes |
| Today | Waking today |
| Tomorrow | Waking tomorrow |
| This Week | Waking later this week (Sunday-to-Saturday) |
| Next Week | Waking next week |
| Later | Waking more than 7 days from now |
| History | Woken or removed entries, newest first |

Sleeping entries are sorted by wake time. Each group header can be collapsed; collapsed groups are remembered (`napCollapsed` setting). Groups with two or more entries have **wake up all** (or **clear history** for History).

Grouping edge cases: an overdue entry that hasn't woken yet (for example while offline) or an entry waking in the first days of next year within a week from now matches no group and isn't shown. Year boundaries break the Today / Tomorrow / This Week / Next Week checks, which compare day-of-year and week numbers within the same year.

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

History entries are erased automatically after the **Remove tabs in Pillowtab history after** setting (1 month by default). The page says "Tabs in your Pillowtab history are removed N days after they wake up" with a link to that setting.

**Edit details** (title, address, pinned, private, open in new window): the dialog is still in the page and the 3.0.0 changelog lists it, but its menu item is commented out (`nap_room.js:262-263`, disabled upstream in Snoozz 2.5.1), so **users can't reach it**.

**Search** (shown when there are at least two entries) starts at 3 characters and shows "Showing X out of Y items". All words must match. It looks in:

- titles and addresses, including the tabs inside windows and selections;
- state words: "recurring", "repeated", "interval", "every" (repeating); "start", "launch", "next time", "open" (startup); "snoozed", "sleeping", "asleep", "napping" (sleeping); "woke", "awake", "manually", "deleted", "removed", "history" (woken). A search matches when it's part of one of these lists, for example "sleep";
- relative times of the wake, creation and modification times: "today", "tomorrow", "yesterday", "this week", "next week", "last week", "later";
- the weekday, day number, month name and AM/PM of the wake, woken and creation dates (for example "friday", "december", "pm").

"wake up all" and "clear history" act on the whole group, **including entries hidden by the current search**.

**Other details**: with no entries at all, the page shows first-run instructions (find and pin the toolbar icon). With entries but nothing matching, an animated alarm clock and "No tabs found :(". After an update, the nap room shows "Pillowtab has been updated to vX 🎉" with a changelog link, once. The page updates live when entries change.

The nap room also shows the line "Like most people, tabs may take 10 minutes to get out of bed". That's no longer accurate: see [Waking up](#waking-up).

## Waking up

### Scheduling

Pillowtab keeps one browser alarm (`wakeUpTabs`). Whenever the list of entries changes, at startup and when an alarm fires, it finds the next sleeping, unpaused entry:

- if it's due within the hour, the alarm is set for its exact time;
- otherwise the alarm is set for one hour from now, to check again;
- if it's already due, it wakes **3 seconds** later (debounced, so several changes in a row wake things once).

When it wakes, every due entry opens at once: one-off entries move to History, repeating entries get their next time. If nothing is sleeping, the alarm is cleared. While the browser is open, tabs normally wake within a few seconds of their time.

### Startup snoozes

A startup snooze is stored with a wake time 20 years ahead and a startup flag. When the browser starts (and also **when Pillowtab is installed, updated or reloaded**), every sleeping startup entry is set to wake now. Repeating startup entries then go back to sleep until the next start.

### Missed wakes (browser closed, computer asleep)

- **Browser closed**: entries that came due while the browser was closed wake about 3 seconds after it starts.
- **Computer asleep**: alarms fire late. Pillowtab also checks again when the computer becomes active (Chrome and Edge: when the idle state becomes "active"; Firefox: on any idle state change).
- **Offline**: when that wake-from-idle check runs and the browser is offline, Pillowtab waits and retries every minute until it's online, so pages don't open as errors. The regular alarm doesn't wait for a connection.

### Private windows

A private single tab reopens in an existing private window, or a new private window if there's none. See [This tab, window and selected tabs](#this-tab-window-and-selected-tabs) for windows and selections.

## Rise and shine page

When a **window** wakes (automatically or with "wake now"), its first tab is Pillowtab's rise and shine page (`html/rise-and-shine.html`). It shows:

- "This window was snoozed at *time on date*";
- "It was scheduled to wake up *N days later*" (or "the next time you opened Chrome/Edge/Firefox"); hover for the exact time;
- the list of the window's tabs with icons. Clicking one switches to that tab and closes the rise and shine page;
- a nap room button.

If the page is opened for an entry that no longer exists, it closes itself after a second. Selections and single tabs don't get this page.

## Notifications and the chime

The **Notifications** setting has three values: **Yes, with sound** (shows notifications and plays a chime), **Yes** (default) and **No**.

| When | Title | Text | Shown when setting is No? |
|---|---|---|---|
| A tab wakes automatically | A tab woke up! | *title* -- snoozed *2 days ago* | No |
| A window wakes automatically | A window woke up! | This window was put to sleep *…ago* | No |
| A selection wakes automatically | *N* tabs woke up! | These tabs were put to sleep *…ago* | No |
| Snoozed with the right-click menu or a shortcut | A new tab is now napping :) | *title or site* will wake up *Tomorrow @ 9 AM*. | No |
| Invalid link or time (right-click, shortcut) | Can't snooze that :( | The link you are trying to snooze is invalid. / The time you have selected is invalid. | **Yes** |
| Pillowtab was updated | Pillowtab has been updated | Click here to see what's new. | **Yes** |

Waking tabs from the nap room, and snoozing from the popup, don't notify.

**Clicking** a wake-up notification focuses the woken tab, or the woken window (switching to its first tab). If it can't be found (already closed), or for any other notification, it opens the nap room.

**The chime** (`sounds/chime.mp3`, two soft bell tones generated by `tools/make_sound.py`) plays with every notification when the setting is "Yes, with sound", including the "napping" and error notifications. In Chrome and Edge it plays from an offscreen document, because a Manifest V3 service worker can't play audio.

## Toolbar badge

The **Show badge on Pillowtab icon** setting: **Waking Up Today** (default) shows the number of sleeping entries due today; **All Snoozed Tabs** shows all sleeping entries (paused and startup entries included); **None** hides it. The badge is blue (`#0072BC`) and hidden when the number is 0. It counts entries, so a snoozed window counts as one. It updates whenever entries or settings change, but not at midnight on its own, so "today" can be stale until something changes.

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
| Snooze tabs using the right-click (context) menu | Checkboxes for the 10 preset options, plus the Morning / Evening / Current Time choice for Weekend, Next Monday, Next Week, Next Month | Next startup, in one hour, this evening, tomorrow morning, weekend; all modifiers Morning | See [Right-click menu](#right-click-menu). The page says "You may select up to five choices", but that isn't enforced. **Bug:** ticking or unticking a checkbox isn't saved on its own (see Gaps). |
| Custom Keyboard Shortcuts | – | – | Per-browser instructions and the list of shortcuts currently set |
| Remove tabs in Pillowtab history after | 24, 48, 72 hours; 7, 14 days; 1, 3, 6 months; 1 year; Never | 1 month (30 days) | History retention. Choosing a shorter time asks for confirmation if it would erase entries now. "Never" is stored as 99999 days. |
| Privacy | – | – | Explains where site icons come from |
| Manage Pillowtab Data | Import, Export | – | See [Import and export](#import-and-export) |
| reset settings to default | – | – | Asks for confirmation, then restores all settings (including collapsed nap room groups). Snoozed entries aren't touched. |

The **About** section shows the version and links to GitHub, the changelog, bug reports, the privacy policy and the licence, and credits Snoozz.

A **Storage** section (local vs synced storage, with a usage bar) is still in the page but hidden, and its code is disabled. Data is always kept in local storage.

## Import and export

**Export** downloads `Pillowtab_export_YYYY_MM_DD.txt`, a JSON file with all entries (sleeping and history) and all settings.

**Import** reads such a file. A file must contain both entries and settings, so exports from the original Snoozz, which didn't include settings, are refused.

- Entries missing an id, title, address(es), wake time or creation time are ignored.
- New entries (unknown id) are added.
- An entry that already exists is replaced only if the existing one is still sleeping and the imported one is newer: it has woken, or it has a later "last modified" time (or one where the existing has none). Otherwise the existing one is kept.
- **Settings are replaced** by the file's settings.
- Nothing is deleted. A message says how many entries were imported, or that the file couldn't be read. Importing twice without reloading Settings shows the failure message even when it worked (see Gaps).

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

`build.py` removes `favicon` and `offscreen` from the Firefox package. There are no host permissions and no content scripts: Pillowtab never reads page contents. `html/settings.html` is listed as web-accessible.

## Data and privacy

- Entries are stored under `snoozed` and settings under `snoozedOptions` in `storage.local`. Nothing is synced between devices.
- No analytics, accounts or servers. The only network request Pillowtab makes itself is for site icons in Firefox: Google's favicon service receives the host name of each snoozed page when it's shown in the nap room or rise and shine page. For a snoozed extension page this host name is that extension's internal ID.
- See [PRIVACY.md](PRIVACY.md).

## Browser differences

| | Chrome / Edge | Firefox |
|---|---|---|
| Background | Manifest V3 service worker (`scripts/service-worker.js`) | Event page scripts (`background.scripts`) |
| Minimum version | Not declared in the manifest. The code uses `runtime.getContexts` (Chrome 116+) for the chime and the `favicon` permission (Chrome 104+). | 140 (`strict_min_version`) |
| Right-click menu | Links only; past times shown but refused with a notification; no icons | Links and tabs; past times greyed out; icons |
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

1. **Right-click menu checkboxes aren't saved.** `settings.js:66` registers `e => save` (returns the function instead of calling it), so ticking or unticking an option is only saved if another setting is changed afterwards.
2. **Unticking every right-click option leaves the old menu in place.** `setUpContextMenus` returns early when the list is empty (`background.js:88`) without removing the existing items.
3. **The "update tabs to the new morning/evening time" prompt never appears.** `settings.js:106` checks for `e.target.id` `morning`/`evening`, but the selects are `morning_h`, `morning_m`, `evening_h`, `evening_m`. The prompt would also only handle whole hours.
4. **Repeating "Every evening" label** reads "This Evening": `common.js:438` passes `'everyday'` but `getEveningLabel` checks for `'every'` (`common.js:651`).
5. **"Saturday" on a Saturday** is today, so it can be in the past (`common.js:449`; the `disabled` line is commented out). From the popup this snoozes a tab that wakes again within seconds.
6. **Nap room hides some entries around New Year**, and overdue entries: `getTimeGroup` (`nap_room.js:342-358`) compares day-of-year and week numbers only within the same year, and has no group for past times.
7. **Startup repeat stores a Day.js object**: `calculateNextSnoozeTime` returns `NOW.add(20, 'y')` without `.valueOf()` for `startup` (`common.js:496`), and `snoozeRecurring`, `editRecurringSnoozed` and `togglePause` store the result directly. Every other type returns a number. Also `snoozeRecurring` checks `data.repeat === 'startup'` (`common.js:336`) where `data.type` is meant, so the `startUp` flag is never set (the code mostly checks `repeat.type` instead, so this is mostly harmless).
8. **Popup Enter key**: the document-level handler calls `snooze(o.time, c)` with undefined variables (`popup.js:52`). It throws only when a choice has the hover-focus class; the choice's own handler still snoozes.
9. **Import messages**: `settings.js:243` and `:246` call `.remove('toast')` on the element, which removes the element itself, so a second import in the same Settings page shows the failure message even if it worked.
10. **Popup shortcut missing from the Settings list**: `settings.js:179` looks for `_execute_browser_action`; Manifest V3 uses `_execute_action`.
11. **Firefox " / tab" hint**: `settings.css:310-313` targets `.right-click span`, but the element has `id="right-click"`, so the Firefox-only "link / tab" wording never shows.
12. **Window snoozing closes unsnoozable tabs** (browser pages, new tabs) along with the window without saving them, and a window with one snoozable tab is still closed entirely.
13. **Private windows and selections reopen in normal windows**; repeating snoozes forget privacy altogether (`openWindow` and `openSelection` don't use the private flag; `snoozeRecurring` doesn't save it).
14. **Wake up all / clear history include entries hidden by search** (`nap_room.js:123`).
15. **Badge "today" count doesn't refresh at midnight.**

### Rough edges

- Out-of-date text: the nap room's "tabs may take 10 minutes to get out of bed" (`nap-room.html:118`); "You may select up to five choices" isn't enforced (`settings.html:168`); the history line reads "99999 days" when set to Never; typos "notifcations", "peform", "Succesfully".
- **Edit details** (title, address, pinned, private, open in new window) is built but unreachable (`nap_room.js:262-263`). Decide whether to finish and enable it, or remove it (and the changelog line that lists it).
- "Week Starts on" doesn't affect "Saturday", "This Week" / "Next Week" grouping or the weekly repeat calculation (Day.js keeps Sunday).
- Startup snoozes also wake when the extension is updated or reloaded, not only at browser start.
- Changing the morning/evening time doesn't move existing one-off snoozes.
- `ftp:` is accepted but current browsers can't open FTP addresses.
- Shortcuts and the right-click menu only snooze single tabs, never windows or selections, and never repeat.
- In Chrome and Edge the right-click menu only appears on links, so the current page can only be snoozed from the popup or a shortcut.
- The popup's hidden "Group" target and hidden Storage setting are dead UI.
- Safari files and docs still describe Snoozz.
- No automated tests.

### Missing features common in other tab snoozers

- **Sync** between devices (`storage.sync` or an export to a cloud drive). The hidden Storage setting shows it was once planned.
- **Customisable presets**: add, remove, rename or reorder popup options (for example "in 3 hours", "later today", "someday" at a random time), and set the right-click options' order.
- **Undo** right after snoozing (for example a button in the notification, or in the popup for a few seconds).
- **Notification buttons**: "snooze again for 1 hour" on a wake-up notification.
- **Bulk actions** in the nap room: select several entries to wake, reschedule or delete; sort options; drag to reschedule.
- **Tab groups** (Chrome/Edge): snooze a tab group and restore it with its name and colour; the hidden "Group" target is a starting point.
- **Quiet hours / do not disturb**: hold wakes during set hours or while in full-screen, and deliver them afterwards.
- **Pause all** snoozes (for a holiday).
- **Wake into the same window** the tab came from, or a chosen window.
- **Statistics** kept locally (how many tabs snoozed, most snoozed sites).
- **Localisation** of the interface and date formats.
- Snooze from the **page** context menu in Chrome and Edge, and window/selection shortcuts.

### Scheduled sites

Comparable extensions such as Tab Siesta let you **schedule sites**: open a set of addresses on a schedule (for example a news site every weekday at 8 AM, or a timesheet every Friday at 4 PM) without first having them open. Pillowtab's repeating snoozes already contain most of the machinery: an entry with one or more addresses (`url` or `tabs`), a `repeat` schedule (`calculateNextSnoozeTime` supports hourly, daily, weekly days and monthly dates), pausing, and opening as a tab, selection or window. What's missing to make it a feature:

- a way to **create** a schedule from the nap room or settings by typing or pasting addresses (or "use the current tabs"), instead of snoozing an open tab;
- **editing** the addresses and title of a schedule (the unreachable Edit details dialog could be the basis);
- options per schedule: open in a new window or the current one, focus it or open in the background, and **skip opening if the site is already open**;
- a separate "Scheduled" group in the nap room, or a dedicated page, so schedules don't mix with snoozed tabs;
- an end date or number of repeats, and one-off schedules for a future date;
- including schedules in export/import (already true for repeating entries).
