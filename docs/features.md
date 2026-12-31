# Back at 9 feature inventory

This is a precise description of what Back at 9 3.2.1 does, written from the code. It's the baseline for deciding what to build or improve next. Where the code's behaviour is surprising or looks like a bug, that's called out in place and collected again under [Gaps and ideas](#gaps-and-ideas).

Main files: `scripts/common.js` (storage, snooze choices and times, bringing tabs back, helpers), `scripts/background.js` (alarms, right-click menu, keyboard commands, notifications), `scripts/rail.js` (the time rail), `scripts/popup.js`, `scripts/nap_room.js` (the Snoozed tabs page), `scripts/settings.js`, `scripts/rise.js` (the Back on time page). Some file names still use the old page names: `html/nap-room.html` is Snoozed tabs and `html/rise-and-shine.html` is Back on time.

Contents:

1. [Words used here](#words-used-here)
2. [The time rail](#the-time-rail)
3. [The popup](#the-popup)
4. [Snooze options and how their times are calculated](#snooze-options-and-how-their-times-are-calculated)
5. [Choose your own time](#choose-your-own-time)
6. [Repeating snoozes](#repeating-snoozes)
7. [What can and can't be snoozed](#what-can-and-cant-be-snoozed)
8. [This tab, window and selected tabs](#this-tab-window-and-selected-tabs)
9. [Right-click menu](#right-click-menu)
10. [Keyboard shortcuts](#keyboard-shortcuts)
11. [Snoozed tabs](#snoozed-tabs)
12. [Address bar search](#address-bar-search)
13. [Coming back](#coming-back)
14. [Back on time page](#back-on-time-page)
15. [Notifications and the chime](#notifications-and-the-chime)
16. [Toolbar badge](#toolbar-badge)
17. [Settings](#settings)
18. [Import and export](#import-and-export)
19. [Look and display](#look-and-display)
20. [Permissions](#permissions)
21. [Data and privacy](#data-and-privacy)
22. [Browser differences](#browser-differences)
23. [Gaps and ideas](#gaps-and-ideas)

## Words used here

- **Entry**: one item in Back at 9's list. It's either a single **tab**, a **window** (several tabs snoozed together) or a **selection** (several selected tabs snoozed together). Snoozed tabs shows one card per entry; the badge counts entries, not tabs.
- **Snoozed**: waiting to come back. **Back** (or "in history"): already opened again, or removed by hand. The code still calls a snoozed entry "sleeping" and coming back "waking".
- **Morning** and **evening**: the two times set in Settings › Your day (9:00 am and 6:00 pm by default).
- **Time modifier**: the Morning / Evening / Current time choice attached to Saturday, Next Monday, Next week and Next month.

## The time rail

The rail (`scripts/rail.js`) is a horizontal line from now into the future, used in the popup and on the Snoozed tabs page. It's split into five equal-width segments: **Today**, **Tomorrow**, **This week**, **Next week** and **Later**. Inside each segment time runs evenly, so an hour today and a day next month are both readable. A segment with no time left in it (This week on the last day of the week) is left out. Later always covers at least 30 days, and stretches to fit the furthest entry. Weeks start on the "Week starts on" day (by default the first day of the week in the browser's language), as in the Snoozed tabs groups. On a narrow rail the segment names shorten (the weekday for Tomorrow, "Week", "Next wk").

- An orange mark is **now**, at the left end.
- Each snoozed entry is a small chip with the site's icon (a window icon for windows and selections). Chips that would touch merge into a stack: on the Snoozed tabs page it shows how many entries it holds; in the popup it shows the first one's icon, drawn as a pile. Entries set for the next startup sit at the start of the rail. Hover a chip to see its titles and times.
- A blue flag shows where the tab being snoozed will land, with its time ("@ 9:00 am" today, "Tue @ 9:00 am" within a week, "12 Jan @ 9:00 am" further out, or "Next startup").

## The popup

Clicking the toolbar icon opens the popup (`html/popup.html`). From top to bottom:

**Snooze what?** Three targets in a segmented control: **This tab**, **Window** and **Selected** (keys T, W and S). A fourth target, "Group", exists in the HTML but is always hidden. Each target is enabled only when it makes sense (see [This tab, window and selected tabs](#this-tab-window-and-selected-tabs)); one that can't be used is faded, and Selected says why when you hover it: "Select two or more tabs first". The default target is:

1. **Selected**, if more than one snoozable tab is selected (highlighted) and the active tab is one of them;
2. otherwise **This tab**, if the active tab can be snoozed;
3. otherwise **Window**, if the window has something snoozable.

**The tab strip** shows what will be snoozed: a tab-shaped chip with the tab's title and icon, or "N tabs from M different websites" (or "N selected tabs from …") with a window or selection icon. If nothing can be snoozed, the chip shows the current page, every option is greyed out, and a note says "This page can't be snoozed. Browser pages like Settings stay open; try a normal website."

**The rail** shows your snoozed entries (see [The time rail](#the-time-rail)). Hovering or focusing an option moves the blue flag to where that option lands.

**When?** Up to ten options numbered 0 to 9 (the ten built-in ones below unless you've changed them in [Settings › Snooze options](#your-own-snooze-options)), then **Choose a time** (key C) and the **Repeat** switch (key R). The options are tiles in two columns, numbered down the left column and then down the right (0 to 4, then 5 to 9), so they read in time order. Each tile shows its number and label on the left, and on the right the day ("Today", "Tue 15 Dec", with the year when it's six months or more away) with the time under it in mono figures. Options whose time has already passed today (This morning after the morning time, This evening after the evening time) are faded and struck through, with no number key. Saturday, Next Monday, Next week and Next month each have a small Morning / Evening / Current time drop-down under their label; changing it updates the time shown and is saved immediately, and the same choice is used by the right-click menu and keyboard shortcuts.

**Footer.** A **Snoozed tabs** button in the middle, with the Back at 9 mark, opens the [Snoozed tabs](#snoozed-tabs) page. At the end, a keyboard icon (hover or focus it to show the popup's keys) and a settings icon.

**After choosing a time**, the entry is saved, and a confirmation replaces the options: "Snoozed", the tab chip, **Back** with the day ("Today", "Tomorrow", "Tuesday 15 Dec", or "Next time Chrome starts") and the time in large figures, and a rail on which the tab's icon lifts off, travels along the line and lands at its time. A bar fills while it waits, labelled "Closing this tab", "Closing this window" or "Closing N tabs". The snoozed tab, tabs or window then close after the **Close the popup after snoozing** delay (1 second by default). The travelling animation is skipped when the delay is under 0.4 seconds or the system asks for reduced motion. For a repeating snooze the day line names the schedule and its first time ("Every morning, first Tue 15 Dec", or "first today").

**Keys inside the popup** (no setup needed):

| Key | Action |
|---|---|
| 0 to 9 | Focus the option with that number (0 is the top one) |
| Enter or Space | Snooze with the focused option, or with the option under the mouse pointer |
| Arrow keys | Move between the options, down a column or across to the other one; Choose a time and Repeat sit under the columns. Options that can't be picked are skipped |
| Shift + Up / Down | On Saturday, Next Monday, Next week or Next month: change Morning / Evening / Current time |
| C | Open "Choose your own time"; press again to close it |
| Escape | Close "Choose your own time" |
| T / W / S | Switch to This tab / Window / Selected |
| R | Turn Repeat on or off |

In Firefox the popup closes itself when you switch tabs.

## Snooze options and how their times are calculated

All times are in the computer's local time zone. "Today", "tomorrow" and weekdays are calendar days, not 24-hour periods. Weeks start on the "Week starts on" day (by default the first day of the week in the browser's language, Sunday in US English; see [Settings](#settings)). That decides "This week" and "Next week", but not the options named after a day: Saturday is always the coming Saturday and Next Monday the coming Monday, and a weekly repeat comes back on its weekday whatever day the week starts on.

The popup shows the labels in sentence case ("Tomorrow morning"); custom options keep the label you gave them.

| # | Option (popup label) | Back at |
|---|---|---|
| 1 | **On next startup** | The next time the browser starts (see [Startup snoozes](#startup-snoozes)). Shown on Snoozed tabs as "next launch". |
| 2 | **In one hour** | Exactly one hour from now. |
| 3 | **This morning** | Today at the morning time. Disabled once that time has passed. |
| 4 | **This evening** | Today at the evening time. Disabled once that time has passed. The label depends on the evening time: "This afternoon" if it's 4 pm or earlier, "Tonight" if it's 8 pm or later, otherwise "This evening". |
| 5 | **Tomorrow morning** | Tomorrow at the morning time. |
| 6 | **Tomorrow evening** | Tomorrow at the evening time ("Tomorrow afternoon" / "Tomorrow night" with the same rule as above). |
| 7 | **Saturday** | The coming Saturday, plus the time modifier. On a Saturday, it means **next** Saturday (a week away), not today. |
| 8 | **Next Monday** | Tomorrow if today is Sunday; otherwise the Monday of next week (so on a Monday, 7 days later). Plus the time modifier. |
| 9 | **Next week** | Seven days from today, plus the time modifier. |
| 0 | **Next month** | The same day next month, plus the time modifier. If next month is shorter, it's clamped to its last day (31 January becomes 28 or 29 February). |

**Time modifier** (Saturday, Next Monday, Next week, Next month): **Morning** = the morning time, **Evening** = the evening time, **Current time** = the hour and minute it is now. The default is Morning for all four. It's stored once (`popup` setting) and shared by the popup, the right-click menu, keyboard shortcuts and Settings.

Morning and evening are read when the option is chosen, and set as a clock time on that day, so they stay correct on days when daylight saving time starts or ends. A one-off snooze stores a fixed time, so changing the morning or evening setting later doesn't move tabs that are already snoozed.

### Your own snooze options

**Settings › Snooze options** changes the list above. It's always open, and lists every option in popup order with its number key, its label and a short description ("Built-in", "In 3 hours", "Friday, at the morning time", or "Hidden from the popup"). Under the list: "N of 10 number keys used."

- **Move** any option up or down with the arrows. The numbers follow the order of the options that are shown: 0 for the first, up to 9 for the tenth.
- **Hide** any option, built-in or custom, and **Show** it again. The popup has room for ten, so showing an eleventh says "The popup has room for ten options. Hide one first." A hidden option leaves the popup only: it can still be ticked for the right-click menu, and its keyboard shortcut still works.
- **Add** a custom option, and **Edit** or **Delete** it later (deleting asks first). Built-in options can't be renamed or deleted. Custom options are tagged "Custom".
- **Reset to the original ten** puts back the ten built-in options in their order and deletes the custom ones, after asking.

A custom option is one of two kinds:

| Kind | Settings | Back at | Automatic label | With Repeat |
|---|---|---|---|---|
| **Delay** | 1 to 999 minutes, hours, days, weeks or months | That long after the moment you choose it. Months are calendar months (31 January + 1 month = 28 or 29 February). | "In 3 hours" | Greyed out ("Can't repeat"): a delay can't repeat |
| **Day and time** | A weekday, and the morning time, the evening time or a set time | The next time that weekday and time come round: today if it's that day and the time is still ahead, otherwise up to a week away | "Friday afternoon" (morning before 12, afternoon before 5 pm, evening before 9 pm, then night) | "Every Friday afternoon": a weekly repeat on that day at that time |

The label box can be left empty to use the automatic label, or filled in (up to 40 characters) to call it anything, for example "Payday". A custom option has no Morning / Evening drop-down. Morning and evening times are read when the option is chosen, as for the built-in ones.

Options are stored as `snoozeOptions` in the settings: `{id}` or `{id, hidden: true}` for built-in options, and `{id: "custom-…", label, hidden, custom: {kind: "delay", amount, unit} | {kind: "day", weekday: 0–6, time: "morning" | "evening" | [hour, minute]}}` for custom ones. A built-in option missing from the list is added at the end; entries that don't make sense are ignored. Export and import carry them with the other settings.

## Choose your own time

**Choose a time** (key C) opens a panel in place of the options: the day on the left, the time on the right, and the result with the **Snooze** button along the bottom. While it's open, **Repeat** sits beside "When?" with a ×, and the rail's flag follows the chosen time.

It opens on the current day and time, with the hour selected, ready to type over. You can't snooze to now, so **Snooze** is off until you change the day or the time; until then the panel follows the clock.

- **Day**: a calendar starting today; past days can't be picked. Its first day of the week follows the "Week starts on" setting. Picking a day keeps the time. **−1 day** and **+1 day** are under it.
- **Time**: hours and minutes, 12- or 24-hour depending on the Time format setting. A complete hour moves on to the minutes, and A or P sets am or pm from any of the boxes, so `9` `30` `A` is 9:30 am. **−1 hr, −5 min, +5 min, +1 hr** are under the clock, and move the day too when they cross midnight. One that would land in the past can't be pressed.
- **Morning**, **Afternoon** and **Evening**, each with its time: your morning and evening from Settings, and 2:00 pm. One that has already passed today says "tomorrow", and picks tomorrow.
- **The result**: the day and time, and how long from now ("in 1 h 31 min"). A typed time that has passed today is kept, with a **Make it tomorrow** link.
- **Enter** snoozes from the clock and the calendar. If the time has passed, it first moves it to tomorrow, and Enter again snoozes. The buttons keep Enter for themselves.
- **Tab** goes from the hour to the minutes, am/pm, the ± buttons, Morning / Afternoon / Evening, then Snooze. Each set of buttons is one stop, and the arrow keys move inside it. Shift+Tab from the hour goes to the ± day buttons, then the calendar's chosen day, where the arrow keys pick the day before or after, or a week away.
- Close the panel with ×, the C key or Escape. It opens on the current time again next time.

## Repeating snoozes

Turn on **Repeat** in the popup (or press R) and the options change to repeating versions, each showing the day and time it first comes back (hover for "First back …"). A repeating entry comes back on schedule, then is snoozed again until its next time, forever, until you pause it, remove it or change it to a one-off time on the Snoozed tabs page. Every time it comes back it opens the page(s) again, even if they're still open from the last time.

| Option with Repeat on | Type | Schedule |
|---|---|---|
| 1. Every browser startup | `startup` | Every time the browser starts |
| 2. Every hour | `hourly` | Every hour at the current minute (for example at :37 past each hour). The first time is the next time the clock reaches that minute, about an hour from now. |
| 3. This morning | – | Not available with Repeat ("Can't repeat") |
| 4. Every day, now | `daily` | Every day at the current time, starting tomorrow |
| 5. Every morning | `daily_morning` | Every day at the morning time, starting today if it hasn't passed yet |
| 6. Every evening | `daily_evening` | Every day at the evening time, starting today if it hasn't passed yet. Labelled "Every afternoon" or "Every night" with the same rule as option 4. |
| 7. Every Saturday | `weekends` | Saturdays at the time given by the time modifier |
| 8. Every Monday | `mondays` | Mondays at the modifier time |
| 9. Every *today's weekday* | `weekly` | Every week on today's weekday at the modifier time; the first time is today if that time is still ahead, otherwise next week |
| 0. Every month | `monthly` | Every month on today's date at the modifier time |
| Choose a schedule | `custom` | See below |

Unlike one-off snoozes, **Every morning** and **Every evening** read the morning or evening setting each time they work out their next time, so changing the setting moves them from their next time onwards. The other types store their hour and minute when created.

**Choose a schedule** opens a form titled "Repeat on your own schedule" with:

- **Weekly** or **Monthly**, in a segmented control.
- **Weekly**: pick one or more weekdays (listed from the "Week starts on" day).
- **Monthly**: pick one or more dates from 1 to 31 on a calendar (click, or drag across dates to select several). From the keyboard, the arrow keys move between dates, Space ticks or unticks one, and Enter snoozes with the ticked dates, or with the date you're on if none is ticked.
- **Time**: the clock (starting at the time now), and **Morning**, **Afternoon** and **Evening**.
- Along the bottom, the schedule ("Mon, Wed every week", "3 days every week", "15th of every month" or "2 days every month") with the day and time it's first back. The Snooze button is enabled once at least one day or date is chosen.

A monthly date the month doesn't have (the 29th to 31st) means that month's last day. So "the 31st" comes back on 30 April and 28 February, and "the 15th and the 31st" comes back on 15 and 30 April.

How the next time is found (`calculateNextSnoozeTime` in `common.js`): for weekly and monthly types it lists the chosen days in this and the next week or month at the chosen time and takes the earliest one still in the future. After a repeating entry comes back, its next time is calculated from the moment it came back.

**Pausing**: on the Snoozed tabs page a repeating entry's menu has **Pause repeating** / **Resume repeating**. A paused entry shows "paused" and is skipped when scheduling. Resuming calculates the next time from now, so missed times aren't made up.

**Private windows**: a repeating tab, window or selection snoozed in a private window reopens in a private window each time.

## What can and can't be snoozed

A tab can be snoozed when its address starts with one of these (`isValid` in `common.js`):

- `http:`, `https:`, `ftp:`
- extension pages: `chrome-extension:`, `moz-extension:`, `web-extension:`, `extension:`
- `read:` (Edge's reader view) and `about:reader` (Firefox's reader view; Back at 9 reopens the original page, not the reader view)
- in **Chrome and Edge only**: `file:` (local files), the browser's own pages (`chrome:`, `edge:`, and `brave:`, `vivaldi:`, `opera:` in those browsers: settings, history, downloads, extensions and so on) and `view-source:` pages. Firefox doesn't let extensions open local files or its `about:` pages.

Everything else is refused, including empty new tab pages (`chrome://newtab`, `edge://newtab`, there's nothing to save), Firefox's `about:` pages, `data:`, `blob:` and `javascript:` addresses.

Separately, the popup and window snoozing skip tabs whose **title** is "New Tab" or "Start Page", or is one of Back at 9's own pages (Snoozed tabs, Settings, Back on time, and the old "nap room" and "rise and shine" titles). This is a title check, so an ordinary website titled exactly "New Tab" is skipped too.

It isn't clear from the code whether a `read:` (Edge reader view) address reopens correctly; Back at 9 doesn't convert it back to the original page as it does for Firefox's reader view.

What's saved for each tab: title (or `host/path` if the tab has no title), address, and whether it was pinned. Each entry also records whether it was snoozed from a private window, and reopens in one. Scroll position, form contents, history (back/forward), tab groups, tab position and container tabs aren't saved.

## This tab, window and selected tabs

**This tab**: snoozes the active tab, then closes it. Enabled only if the active tab can be snoozed.

**Window**: snoozes every snoozable tab in the current window (skipping the ones above), keeping their order, then closes the tabs it snoozed. Tabs it couldn't snooze stay open, and the window closes only if every tab in it was snoozed. Enabled when the window has at least two snoozable tabs, or one snoozable tab that isn't the active tab. If only one tab qualifies, it's saved as a single-tab entry. The entry is titled "N tabs from M different websites"; it's marked private if any of its tabs was private.

**Selected**: snoozes the selected (highlighted, using Ctrl/Shift-click on tabs) snoozable tabs as one entry titled "N selected tabs from …", then closes them. Selected tabs that couldn't be snoozed stay open. Enabled only when the active tab is part of a selection of at least two snoozable tabs.

How they come back:

| Entry | Reopens |
|---|---|
| Tab | In the background (not focused), pinned if it was, in the window the **Where tabs come back** setting picks (see [Which window](#which-window)): by default the window it was snoozed from. If no suitable window is open, in a new window with just that tab. If it was private: in a private window, or a new private window with just that tab. |
| Selection | As background tabs, in the window the same setting picks (or a private window, if it was private). With no suitable window open, in a new window with just those tabs. |
| Window | In a new window that starts with the [Back on time page](#back-on-time-page), followed by the tabs, and the window is focused. If the focused normal window contains nothing but new-tab / Back at 9 pages, the tabs open there instead. A window snoozed from a private window comes back as a new private window with just its tabs, without the Back on time page (Chrome and Edge don't open extension pages in private windows). |

Anything snoozed from a private window reopens in a private window, and anything else in a normal window, even when a private window is in front. If Back at 9 is no longer allowed in private windows when it comes back, it reopens in a normal window. Snoozing in a private window requires allowing Back at 9 in private windows (Chrome/Edge: "Allow in Incognito/InPrivate"; Firefox: "Run in Private Windows").

## Right-click menu

Right-clicking a **link** shows Back at 9's options for that link. Right-clicking anywhere else on a **page** (not on a link, selected text or an image) shows them for the page itself. In **Firefox**, right-clicking a **tab** on the tab strip shows them too.

- With **one** option chosen in Settings, the menu shows a single item, for example "Snooze in one hour".
- With **several**, it shows a **Snooze** submenu with the same names as the popup: "On next startup", "In one hour", "This morning", "This evening", "Tomorrow morning", "Tomorrow evening", "Saturday", "Next Monday", "Next week", "Next month". Custom options show their own names ("In 3 hours", "Friday afternoon").
- Deleting a custom option takes it off the menu.
- Default options: next startup, in an hour, this evening, tomorrow morning, the weekend.
- Firefox shows each option's icon and greys out options whose time has passed. Chrome and Edge always show all options; choosing one that has passed shows a "That time has passed" notification ("This Morning was earlier today. Choose a later time.").

Snoozing a **link** saves the link's address with the link text as its title (or the selected text if there's no link text) and leaves the current page open; it doesn't need the link to be open. Snoozing a **page**, or a **tab** (Firefox), saves that tab's address, title and pinned state, then closes the tab. A link, page or tab snoozed from a private window reopens in a private window. A "Snoozed until tomorrow at 9:00 am" notification confirms when it comes back, with the page's title (and the site, for a link). A link that can't be snoozed gives "This link can't be snoozed"; a page that can't be snoozed gives "This page can't be snoozed".

Right-click snoozes are always one-off, never repeating.

## Keyboard shortcuts

The manifest defines these commands. **None has a key assigned by default**; set them on `chrome://extensions/shortcuts` (Chrome), `edge://extensions/shortcuts` (Edge) or about:addons › gear icon › Manage Extension Shortcuts (Firefox). Settings › Keyboard shortcuts links to the right page and lists every command with its keys, or "Not set".

| Command | Description in the browser |
|---|---|
| `_execute_action` | Open the Back at 9 popup |
| `nap-room` | Open Snoozed tabs |
| `startup` | Snooze on next startup |
| `in-an-hour` | Snooze in one hour |
| `today-morning` | Snooze this morning |
| `today-evening` | Snooze this evening |
| `tom-morning` | Snooze tomorrow morning |
| `tom-evening` | Snooze tomorrow evening |
| `weekend` | Snooze Saturday |
| `monday` | Snooze next Monday |
| `week` | Snooze next week |
| `month` | Snooze next month |
| `custom-1` to `custom-5` | Snooze with custom option 1 to 5 |

`custom-1` is the first custom option in the order Settings › Snooze options lists them (hidden ones included), `custom-2` the second, and so on; moving custom options changes which shortcut snoozes with which. Settings › Keyboard shortcuts shows the option each one uses ("Snooze with custom option 1: In 3 hours", or "(none yet)"). With no such custom option, pressing the shortcut shows "There's no custom option N" instead.

Snooze commands work like the right-click menu on the **active tab**: same times (with the time modifier), same notifications, same "can't be snoozed" checks, private windows remembered, and the tab closes. They always snooze a single tab, never a window or selection, and never repeat. `nap-room` opens or reuses the Snoozed tabs tab.

## Snoozed tabs

The Snoozed tabs page (`html/nap-room.html`) lists every entry on a timeline, in the order they come back. Open it from the popup's **Snoozed tabs** button, the **Snoozed tabs** button on the Settings and Back on time pages, the `nap-room` shortcut, or by clicking a notification.

**Header.** The Back at 9 name (click it to scroll to the top), the search box and a settings button.

**Next back.** The next entry to come back (one-off or repeating, not paused, not startup): its time in large figures, its title, and its site with how long until it's back ("github.com · in 1 h 10 min"). The label says "Next back", "Next back · tomorrow" or "Next back · Fri 18 Dec". With only startup entries waiting it says "The next time Chrome starts"; with nothing waiting, "Nothing snoozed right now". Beside it, counts: **due now** (only when something is overdue), **snoozed**, **back today** and **in history**.

**Overview rail.** Every snoozed entry that isn't paused, on [the time rail](#the-time-rail). Clicking a chip or stack scrolls to its entries and briefly highlights them, opening any group, block or Later strip they're folded into. While searching or filtering, chips that don't match are dimmed.

**Groups**, in this order (empty groups are hidden):

| Group | Contains |
|---|---|
| Due now | One-off entries whose time has passed but that haven't come back yet ("missed while the browser was closed"). Normally they open within seconds, so this group is rarely seen. |
| Next startup | One-off startup snoozes, marked "next launch" |
| Today | Back later today. A line marks the current time. |
| Tomorrow | Back tomorrow |
| This week | Back later this week (weeks start on the "Week starts on" day) |
| Next week | Back next week |
| Later | Back after next week |
| Repeating | Repeating entries (including paused ones), in the side column |
| History | Entries that came back or were removed, in the side column |

Entries are sorted by the time they come back, and each row shows that time on the left, with the day in Due now, This week, Next week and Later. Dates are compared as whole dates, so the groups also work across New Year. Each group header can be collapsed; collapsed groups are remembered (`napCollapsed` setting), but every group opens while searching or filtering. Groups with two or more entries, and Due now, have **Open all N** ("Open it now" for one due entry).

**Shared times are printed once.** Single tabs that come back in the same minute form one block: the time and "N tabs" on the left, the cards stacked on the right. A block of more than four shows the first three and **Show N more**. Windows and selections always get their own row.

**Later is folded** into a calendar strip when it has four or more entries: "N tabs from Sat 9 Jan to Fri 12 Mar", with one bar per day (per week beyond 45 days, per month beyond 180), as tall as its count. **Show all** lists them; **Collapse** folds them again. While searching, Later is always listed.

**Repeating and history at the side.** When the timeline has one-off entries and nothing is searched or filtered, Repeating and history move to a side column:

- **Repeating** lists each repeating entry with its schedule and the day it next comes back: "Weekdays @ 9:00 am · next Fri 11", "Every morning @ 9:00 am · next today", "Every hour @ :37", "Monthly on the 1st, 15th @ 9:00 am", "Every launch", or "paused".
- **Back already** lists the four most recent history entries ("Back today @ 8:52 am", "Opened early …", "Removed …"), says how long history is kept, and has **See all N** (or **See history**), which turns on the History filter.

Otherwise (while searching or filtering, or when there are no one-off entries) they're shown as the Repeating and History groups at the end of the timeline.

**Each snoozed entry** is a tab-shaped card with its icon, title and a meta line: "github.com · snoozed today @ 8:52 am" (or "edited …"), or "Window · 5 tabs from 3 sites · snoozed …". On the right, how long until it's back ("in 45 min", "in 21 h", "in 5 days", or "due 2 h ago"). The title of a single tab is a link: clicking it opens the page in a new tab without bringing the entry back. Clicking a window's or selection's title or icon lists its tabs, each a link. Buttons:

- **Open now** (sun): opens the entry now, without a notification. A one-off entry moves to History; a repeating entry opens but keeps its next scheduled time.
- **More actions**:
  - **Edit time**: opens the popup's options in a dialog titled "Change when it comes back". Pick any option, a custom time, or a repeating schedule; you can also turn a repeating entry into a one-off one, or the other way round. The confirmation says "Moved". What's snoozed can't be changed.
  - **Duplicate with a new time**: the same dialog, titled "Snooze a copy"; it saves a copy with the new time ("Copied") and keeps the original.
  - **Pause repeating / Resume repeating**: repeating entries only (see [Repeating snoozes](#repeating-snoozes)).
- **× (Remove)**: stops the entry from coming back and moves it to History as "removed". It isn't erased yet.

**History** is grouped by the day entries came back ("Today", "Yesterday", "Fri 11 Dec"), newest first, each with its count. Each row shows the time it came back and "came back", "opened early" (opened before its time) or "removed". The same page coming back several times in one day (a repeating snooze) folds into one row: "came back 3 times, last 9:00 am", with "3×", and the day's header adds "· N pages". Each row has:

- **Snooze again**: the Edit time dialog; the entry is snoozed again with the new time.
- **× (Remove from history)**: erases the entry permanently, or every entry folded into the row, with no confirmation. **Clear history** (shown for two or more) asks first: "Remove N tabs from history? You can't undo this."

History entries are erased automatically after the **Remove tabs from history** setting (1 month by default). The page says "History is kept for N days." (or "History is kept until you remove it." when it's set to Never) with a **Change** link to that setting.

**Titles are cleaned up for display only**; the stored titles don't change and search still uses them:

- an address shown as a title loses its `https://`, `www.`, trailing slash and tracking parameters (`utm_…`, `fbclid`, `gclid` and similar);
- a suffix that only repeats the site's name goes ("Video title - YouTube" becomes "Video title" on youtube.com);
- a window or selection still called "N tabs from M websites" is shown as its first tab's title "and N more".

**Density.** **Comfortable** or **Compact** rows. Until you choose, the page is compact when more than 25 entries are snoozed. The choice is kept in the page's own local storage, not in the settings, so it isn't exported.

**Search** filters as you type, from the first letter, after a short pause in typing, and shows "Showing X of Y". The box is disabled while there are fewer than two entries. Each word can appear anywhere and in any order, so "back github" finds "GitHub - sarilouis/back-at-9". Every word has to be found in at least one of:

- the title or address, including the tabs inside windows and selections (part of a word is enough);
- these whole words:
  - state, in the pages' own words: "snoozed"; "due" (or "due now": its time has passed and it's about to come back); "repeating", "repeat", "every"; "paused"; "startup", "launch" (or "next startup"); "back" or "history" (came back or was removed); "on time" (came back at its time); "early" (opened by hand before its time); "removed"; "window", "selection". The words Snoozz used still work: "sleeping", "asleep", "napping", "recurring", "start", "woke", "awake", "manually", "deleted";
  - relative dates of the return, creation and modification times: "today", "tomorrow", "yesterday", "this week", "next week", "last week", "later";
  - the weekday and month of the return (or the day it came back) and creation dates, for example "friday" or "december".

Dates only count as whole words, so typing "fri" or "pm" searches titles and addresses only. Matching words are highlighted in the titles. In a window or selection where some tabs match, the entry opens and lists only those tabs, with "N other tabs" after them. With nothing matching: "No snoozed tabs match "…"." and **Clear search**, or "Nothing here matches these filters." and **Show everything**.

**Filters**, under the rail: **Snoozed**, **Repeating**, **Windows** (windows and selections) and **History**, each with its count. Click one to show only those entries, click it again to show everything; one at a time. **Clicking a site's icon** (on an entry, or on a tab inside a window) shows everything from that site, including windows with a tab from it, which open to list just those tabs; the site appears as a button with ×, and clicking it, or the icon again, removes it. A hint says "Click a site's icon to see only that site" until you do. `www.` is ignored, so www.github.com and github.com are the same site. Filters combine with the search words and with each other, and the count shows how many entries are left.

Keys:

| Key | Action |
|---|---|
| / or Ctrl+F | Jump to the search box (Ctrl+F only while the search box is enabled; otherwise the browser's own find opens) |
| Down / Up | From the search box, move through the results: entry titles, and the shown tabs inside windows. Up from the first result goes back to the search box. |
| Enter | In the search box, go to the first result. On a result: open the page in a new tab without bringing the entry back, or list or hide a window's tabs. |
| Escape | Clear the search words; press again to clear the filters |

"Open all" and "Clear history" act only on the entries the search shows.

**Other details**: with no entries at all, the page shows an empty rail with a "Your next tab" flag, "Nothing snoozed", and three first steps (pin or find the Back at 9 icon, snooze a tab, or right-click). After an update, a banner says "Back at 9 has been updated to version X." with a changelog link, once. The page redraws when entries change, and every minute, so the relative times, the now line and Due now follow the clock. The footer says "Tabs come back at their time, or as soon as your browser is open again." and lists the page's keys.

## Address bar search

Type **zz**, then a space, in the address bar (Chrome, Edge, Firefox) to search Back at 9 without opening Snoozed tabs. It uses the [Snoozed tabs search](#snoozed-tabs): words in any order, across titles and addresses, and whole words like "tomorrow" or "recurring".

- Up to 8 suggestions, snoozed entries first (soonest first), then history (most recent first). Each shows the page's title, when it's back ("back tomorrow @ 9:00 am", "back when Chrome starts", "paused", or "came back Mon 14 Dec") and its address; a tab inside a snoozed window or selection is suggested on its own, with the window's name. In Chrome and Edge the matching words are highlighted.
- **Choosing a suggestion just opens the page** (in the current tab; Alt+Enter for a new tab). The entry stays snoozed and still comes back at its time, so opening one by mistake loses nothing.
- The first line, **Search snoozed tabs for "…"**, opens Snoozed tabs with that search filled in.

The keyword is set in the manifest (`omnibox`) and can't be changed in Settings. No extra permission is needed.

## Coming back

### Scheduling

Back at 9 keeps one browser alarm (`wakeUpTabs`). Whenever the list of entries changes, at startup and when an alarm fires, it finds the next snoozed, unpaused entry:

- if it's due within the hour, the alarm is set for its exact time;
- otherwise the alarm is set for one hour from now, to check again;
- if it's already due, it opens **3 seconds** later (debounced, so several changes in a row open things once). The list is read again at that moment, so changes made in those 3 seconds aren't lost.

When the alarm fires, every due entry opens at once: one-off entries move to History, repeating entries get their next time. If nothing is snoozed, the alarm is cleared. While the browser is open, tabs normally come back within a few seconds of their time. While an entry is due but hasn't opened (with [Sync](#sync), it may be waiting for another device), the alarm checks again every minute.

### Startup snoozes

A startup snooze is stored with a time 20 years ahead and a startup flag (repeating ones too). When the browser starts, every snoozed startup entry is set to come back now. Installing, updating or reloading Back at 9 doesn't count as a start. Repeating startup entries are then snoozed again until the next start.

### Missed times (browser closed, computer asleep)

- **Browser closed**: entries that came due while the browser was closed open about 3 seconds after it starts.
- **Computer asleep**: alarms fire late. Back at 9 also checks again when the computer becomes active (Chrome and Edge: when the idle state becomes "active"; Firefox: on any idle state change).
- **Offline**: when that check runs and the browser is offline, Back at 9 waits and retries every minute until it's online, so pages don't open as errors. The regular alarm doesn't wait for a connection.

### Which window

The **Where tabs come back** setting (Settings › Coming back) decides where a tab or a selection opens when it comes back by itself:

- **Where they came from** (default): the window it was snoozed from, if that window is still open. Otherwise the window you're using.
- **The window you're using**: the focused window or, while you're in another app, the one you used last. A tab from a private window goes by the private windows, anything else by the normal ones.
- **A new window**: a new window. Everything that comes back at the same moment shares one new window (one for private tabs, one for the rest).

A snooze records its window's id and a random id for the browser session (kept in `storage.session`, which the browser clears when it closes). Window ids are reused after a restart, so a window only counts while the session is the same: after the browser restarts, and for startup snoozes, "Where they came from" acts like "The window you're using". Snoozing from the popup, the right-click menu or a shortcut records the window; entries snoozed before 3.0.0, imported entries and links pasted in Settings have no window. A private entry only goes to a private window.

The last window used is the one the browser reports (`windows.getLastFocused`). When that's a popup, or a window of the other kind (private or not), it's the last suitable one that's still open among those the background noted as the focus moved (their ids, in `storage.session`). The newest window is used only when neither knows.

Opening an entry from Snoozed tabs ("Open now", "Open all") always opens it in the window you're using, whatever the setting. Whole windows aren't affected: they come back as a window, as described above.

### Private windows

Tabs, windows and selections snoozed from a private window reopen in a private window. See [This tab, window and selected tabs](#this-tab-window-and-selected-tabs). Back at 9's own pages (Snoozed tabs, Settings) always open in a normal window.

## Back on time page

When a **window** comes back (automatically or with "Open now"), its first tab is Back at 9's Back on time page (`html/rise-and-shine.html`). It shows:

- a headline: **Back on time.**, **Back early.** (opened by hand more than a minute before its time) or **Back.** (a one-off window that opened more than 10 minutes late);
- "Snoozed **today @ 9:00 am**, back **Fri 11 Dec @ 9:00 am**, 2 days 16 hours later." (or "back **when Chrome started**"). A late window adds "It was due … while Chrome was closed or asleep.";
- a short timeline from the moment it was snoozed to the moment it came back, with the time in between;
- **Open Snoozed tabs** and **Close this page** buttons, at the top;
- "N tabs are back", and the window's tabs in two columns of one-line rows (one column on a narrow window), each with its icon, title and site. A long title is cut off to fit, and shown in full when you hover it. Clicking one switches to that tab and closes the Back on time page; a tab that's no longer open is marked as gone.

If the page is opened for an entry that no longer exists, or without one, it closes itself after a second. Selections and single tabs don't get this page.

## Notifications and the chime

The **When a tab comes back** setting has three values: **With sound** (shows notifications and plays a chime), **Silent** (default) and **Off**.

| When | Title | Text | Shown when the setting is Off? |
|---|---|---|---|
| A tab comes back automatically | Back: *title* | Snoozed *Fri @ 4:12 pm* on *site* | No |
| A window comes back automatically | Window back: *5 tabs from 3 different websites* | Snoozed *today @ 9:00 am* | No |
| A selection comes back automatically | Back: *5 tabs from 3 different websites* | Snoozed *…* | No |
| Snoozed with the right-click menu or a shortcut | Snoozed until *tomorrow @ 9:00 am* (or *Fri @ 9:00 am*, or *the next time Chrome starts*) | The page's title; for a link, its text and site | No |
| A link that can't be snoozed (right-click) | This link can't be snoozed | Only web addresses can be snoozed. Try a link to a normal website. | **Yes** |
| A page that can't be snoozed (right-click, shortcut) | This page can't be snoozed | Browser pages like Settings stay open. Try a normal website. | **Yes** |
| A time that has passed (right-click, shortcut) | That time has passed | *This Morning* was earlier today. Choose a later time. | **Yes** |
| A custom shortcut with no custom option | There's no custom option *N* | Add one in Back at 9's settings, under Snooze options. | **Yes** |
| Back at 9 was updated | Back at 9 has been updated | See what's new. | **Yes** |

Times follow the 12- or 24-hour setting. The day reads "today", "yesterday", "tomorrow", a weekday within a week, or a date. Opening tabs from Snoozed tabs, and snoozing from the popup, don't notify.

**Clicking** a "Back" notification focuses the tab that came back, or the window (switching to its first tab). If it can't be found (already closed), or for any other notification, it opens Snoozed tabs.

**The chime** (`sounds/chime.mp3`, two soft bell tones generated by `tools/make_sound.py`) plays with every notification when the setting is With sound, including the "Snoozed until" and error notifications. Settings has a **Play chime** button to hear it. In Chrome and Edge it plays from an offscreen document, because a Manifest V3 service worker can't play audio.

## Toolbar badge

**The toolbar icon** is the blue clock-@ on light toolbars and a lighter blue one on dark toolbars (`icons/ext-icon-16-dark.png`, `-32-dark.png`). Firefox swaps them itself, following the browser theme (`theme_icons`, added to the Firefox manifest by `build.py`). Chrome and Edge have one icon for every theme, so Back at 9 sets it from the browser's light or dark mode: when the browser starts and when the extension is installed or updated (the background asks an offscreen document), and whenever one of its pages is open, including the popup. A custom browser theme with a dark toolbar but light mode keeps the darker icon.

The **Number on the toolbar icon** setting: **Back today** (default) shows the number of snoozed entries due today; **All snoozed** shows all snoozed entries (paused and startup entries included); **None** hides it. The badge is orange (`#FF5B2E`) with white figures, and hidden when the number is 0. It counts entries, so a snoozed window counts as one. It updates whenever entries or settings change, at browser start, and on every check for due tabs (at least once an hour while something is snoozed), so it's also right after a restart and soon after midnight.

## Settings

Open Settings from the popup's gear icon, the gear icon on Snoozed tabs, or the browser's extension options. A side menu lists the sections and marks the one you're reading. Changes save immediately. Most choices are segmented buttons; the rest are menus. Defaults come from `DEFAULT_OPTIONS` in `common.js`, applied on install and update without overwriting existing values.

| Section | Setting | Options | Default | Effect |
|---|---|---|---|---|
| Your day | Morning | 12:00 am to 11:55 am in 5-minute steps | 9:00 am | Used by This morning, Tomorrow morning, the Morning modifier and Every morning |
| Your day | Evening | 12:00 pm to 11:55 pm in 5-minute steps | 6:00 pm | Used by This evening, Tomorrow evening, the Evening modifier and Every evening; also sets the afternoon / evening / night label, which the hint under it explains |
| Appearance | Theme | Light, Dark, System | Light | See [Look and display](#look-and-display) |
| Appearance | Time format | 12-hour, 24-hour | The browser language's usual clock (12-hour in US English) | How times are shown, and the time pickers |
| Appearance | Week starts on | Sunday … Saturday | The browser language's first day of the week (Sunday in US English) | Where "This week" and "Next week" begin (Snoozed tabs groups, the rail, the Later calendar strip's weeks), the first day in the date picker, and the order of weekdays in the repeat form, in a repeating entry's label and in the custom option form. It doesn't change "Saturday" or "Next Monday", which always mean the coming one. |
| Coming back | Where tabs come back | Where they came from, The window you're using, A new window | Where they came from | See [Which window](#which-window) |
| Coming back | When a tab comes back | With sound, Silent, Off; and Play chime | Silent | See [Notifications](#notifications-and-the-chime) |
| Coming back | Number on the toolbar icon | None, Back today, All snoozed | Back today | See [Toolbar badge](#toolbar-badge) |
| The popup | Close the popup after snoozing | At once, After 1 s, After 2 s | After 1 s | How long the confirmation shows before the popup and the tabs close. "At once" is stored as 1 millisecond. |
| Snooze options | – | Move, hide, add, edit and delete popup options | The ten built-in options in their original order | See [Your own snooze options](#your-own-snooze-options) |
| Right-click menu | – | Checkboxes for the 10 built-in options and any custom ones, plus the Morning / Evening / Current time choice for Saturday, Next Monday, Next week, Next month | Next startup, in one hour, this evening, tomorrow morning, Saturday; all modifiers Morning | See [Right-click menu](#right-click-menu). Timed options show their time ("9:00 am", or "Tue 9:00 am"). Each tick or untick is saved immediately and the menu is rebuilt; unticking every option removes the menu. In Firefox the description also mentions tabs. |
| Keyboard shortcuts | – | – | – | Per-browser instructions (in Firefox, click `about:addons` to copy it) and a table of every command with its keys, set ones first |
| History and data | Remove tabs from history | After 24, 48, 72 hours; 7, 14 days; 1, 3, 6 months; 1 year; Never | After 1 month (30 days) | History retention, counted from when tabs come back. Choosing a shorter time asks for confirmation if it would erase entries now. "Never" is stored as 99999 days. |
| History and data | Your snoozed tabs and settings | Import, Export | – | See [Import and export](#import-and-export). A file can also be dropped anywhere on the page. A second line tells people coming from Snoozz to export there, turn Snoozz off, import here and set their keyboard shortcuts again. |
| History and data | Snooze a list of links | Paste links | – | See [A list of links](#a-list-of-links) |
| History and data | Automatic backups | Off, Daily, Weekly | Off | See [Automatic backups](#automatic-backups) |
| Sync | Sync snoozed tabs across devices | Off, On | Off | See [Sync](#sync). Belongs to this browser: it isn't itself synced, exported or reset. Hidden in Safari. |
| Sync | Bring tabs back on | The device I'm using, All my devices | The device I'm using | Shown while sync is on. See [Which device](#which-device) |
| Sync | This device's name | Text | "Chrome on Windows" and so on | Shown next to this device's snoozes on the others. Belongs to this browser. |
| Sync | Synced | – | – | When it last synced, the space used out of 100 KB (with a bar), snoozes that don't fit, the last error, and the other devices with the day each was last used |
| Sync | Remove synced data | Turn off and remove | – | Asks for confirmation, turns sync off here and empties the sync area. Snoozes here stay. Devices that still have sync on upload theirs again. |
| History and data | Privacy | – | – | Explains where site icons come from, and that Sync goes through the browser account |
| History and data | Reset settings | Reset | – | Asks for confirmation, then restores all settings (including collapsed Snoozed tabs groups, and the snooze options, which deletes custom ones). Automatic backups go back to Off and the downloads permission is given back. Snoozed tabs aren't touched. |

**Your day** also draws the day as a 24-hour ruler with the morning and evening times on it. Drag either handle to change its time, in 5-minute steps; morning stays before noon and evening after it, as the menus allow. The menus under the ruler stay the real inputs.

Messages appear as short notices at the bottom of the page for 4 seconds (8 after importing a file from Snoozz): "Copied to clipboard", the result of an import, a list of links or a backup, or what was wrong with a file.

The **About** footer shows the version and links to GitHub, the changelog, bug reports, the privacy policy and the licence, and credits Snoozz.

Data is always kept in local storage; [Sync](#sync) copies it to sync storage as well. The old Storage section (local vs synced storage, with a usage bar) is gone from the page; its code (`calculateStorage`) is still in `settings.js` but never runs.

## Sync

Settings › Sync shares snoozed tabs and settings between your browsers through the browser's own sync (`storage.sync`): your Google account in Chrome, your Microsoft account in Edge, your Mozilla account in Firefox. There's no Back at 9 server. It's off until you turn it on, in each browser. It only syncs between browsers of the same kind (Chrome with Chrome, Firefox with Firefox), and only if the browser's own sync is on with Extensions (Firefox: Add-ons) ticked; otherwise the data just stays in that browser. Safari doesn't sync extension data, so the setting is hidden there. The code is in `scripts/sync.js`.

**What syncs**: every snooze that's still waiting, and every setting except Automatic backups (it needs each browser's own downloads permission). History stays on each device. Snoozes from private windows never leave the device. A snooze's window (for [Which window](#which-window)) and a startup snooze's time belong to the browser and aren't synced.

**How**: pages keep reading and writing local storage. The background compares three things a moment after anything changes, and every 5 minutes: the local data, the sync area, and what the two last agreed on (`syncState`). What changed since then wins; when both sides changed, this browser's change wins. Each snooze is one item in the sync area (`s:<id>`), a big window is split over several (`s:<id>:2`, …) so it fits the 8 KB per item limit, and each setting is one item (`o:<key>`). A snooze that comes back, is opened or is removed leaves an end marker for 30 days, so devices that were off hear about it. Turning sync on joins this browser's snoozes to the synced ones (nothing is replaced) and takes the synced settings.

**Space**: browsers give an extension 100 KB of sync storage: about 250 to 350 waiting tabs, counting the tabs in windows. If a snooze doesn't fit, it still works but stays on this device, says "not synced" on Snoozed tabs, and Settings says how many don't fit. The snoozes coming back soonest get the room first.

**On Snoozed tabs** a snooze made on another device says where it came from: "snoozed today @ 9:00 am · from Firefox on Mac".

### Which device

**Bring tabs back on** decides where a due tab opens:

- **The device I'm using** (default): each device notes in the sync area when it was last in use (the computer active, not idle or locked; at most every 4 minutes, and when you come back to it). When a tab is due, the device used most recently brings it back; the others just move it to History when they hear it's back. A device nobody is using waits, so a tab due while you're away comes back on the first device you use. If the device in use doesn't bring it back within 3 minutes (closed just then), any device in use takes over. Startup snoozes come back in the first browser that starts. Sync can take seconds to minutes to reach the other devices, so with two computers in use at the same moment a tab can now and then open on both.
- **All my devices**: each device brings the tab back itself, with its own notification, and keeps its own History. A tab opened early or removed on one device ends on all of them. Startup snoozes open when each browser starts.

With only one device using sync, tabs come back as they do without it.

## Import and export

### Export

**Export** opens a dialog to choose what goes in the file:

- **Snoozed tabs** (ticked), **History** (unticked) and **Settings** (ticked), each with its count.
- **Backup file**: `BackAt9_export_YYYY_MM_DD.json`, which can be imported again. It holds `format: "backat9-export"`, a format `version` (1), the Back at 9 version, the export time, the chosen entries and, if ticked, the settings.
- **Readable list**: `BackAt9_tabs_YYYY_MM_DD.html`, a page of links in Back at 9's colours (light or dark, following the system) with when each entry comes back (or when it came back): snoozed entries soonest first, then history newest first. Settings aren't included. It opens in any browser and can be imported back as a list of links.

### Import

**Import** (or dropping a file anywhere on the settings page, which shows "Drop the file to import it") reads:

- A Back at 9 backup file, the `{tabs, options}` `.txt` files from earlier versions (Pillowtab, `BackAt9_export_*.txt`, Snoozz), or an export from older Snoozz versions, which is just a list of entries.
- Anything else is searched for links (see [A list of links](#a-list-of-links)).

A file that is JSON but not one of these, a backup from a newer format version, or a file with no tabs or links gets a notice saying so; nothing changes.

For a backup, a dialog shows where it's from (export date and Back at 9 version, when the file has them) and what will happen, before anything changes. For a file without the `format` field (Snoozz, or an earlier version of Back at 9) it also says: "If this file is from Snoozz, turn Snoozz off before you import, or both will bring these tabs back. Your keyboard shortcuts aren't in the file: set them again under Keyboard shortcuts afterwards."

- **To add**: entries with an id that isn't here.
- **To update**: an entry that exists here is replaced only if the one here is still snoozed and the imported one is newer: it has come back, or it has a later "last modified" time (or one where the existing has none).
- **Already here**: everything else that exists here; it's left as it is.
- **History older than the history setting** isn't added, as it would be removed again straight away. With "Replace my settings" ticked, the file's history setting is used.
- **Skipped**: entries missing an id, title, address(es), time to come back or creation time, and addresses this browser can't open (for example a local file exported from Chrome, imported into Firefox). Tabs of a window that can't be opened are dropped; a window with none left is skipped. If an id appears twice in the file, the later one is used.
- **Overdue** snoozed entries (their time has passed; not paused) get a choice: **Bring them back in an hour** (default), **Bring them back one at a time, every 10 minutes**, or **Open them now**. Overdue repeating entries move to their next time, and "next startup" entries wait for the next startup, without asking.
- **Replace my settings with the ones in this file** (unticked; shown only when the file has settings). This includes the snooze options. Settings the file doesn't have get their default and old formats are converted. Automatic backups stay as they are on this device.

Nothing is deleted. A notice then says what happened, for example "*file*: Added 5 tabs, updated 1 and replaced your settings." For a file without the `format` field that added or updated entries, the notice adds "If you used keyboard shortcuts in Snoozz, set them again under Keyboard shortcuts." and stays for 8 seconds. You can import the same file again straight away.

### A list of links

**Paste links** (Settings › History and data › Snooze a list of links), or importing a file that isn't a backup, opens a dialog with a text box:

- Addresses are found in plain text (`http`, `https`, `ftp` and `file` addresses, anywhere in the text) or, for a page of links such as a browser's bookmarks export or Back at 9's readable list, in its links, using each link's text as the title. Other entries get the address as their title. Repeats and addresses this browser can't open are left out.
- **Back**: the popup's options, in the order set in [Settings › Snooze options](#your-own-snooze-options), including custom ones and leaving out hidden ones and times that have passed today; Tomorrow morning is chosen first (or the first option, if it's hidden). Saturday, Next Monday, Next week and Next month use the right-click menu's Morning / Evening / Current time choice. The dialog shows the resulting time.
- **Keep them together and bring them back as one window** (for two or more addresses): one window entry instead of one entry per address.

### Automatic backups

**Automatic backups** (Off, Daily, Weekly) saves a full backup file (snoozed tabs, history and settings) to `Downloads/Back at 9 backups/BackAt9_backup_YYYY_MM_DD_HHmm.json`, without asking where.

- Turning it on asks for the `downloads` permission (an optional permission, so installing or updating Back at 9 doesn't ask for it). Saying no leaves backups off. Turning backups off, or resetting settings, gives the permission back.
- The background checks every hour and makes a backup when the last one is a day or a week old, so a backup that was due while the browser was closed is made soon after it opens. The first one is made about a minute after turning it on.
- Back at 9 keeps its 5 newest backups: it deletes older files it saved itself (and their entries in the browser's download list). Files that were moved or renamed are left alone.
- Under the setting: the time of the last backup and a **Back up now** link.
- The setting belongs to the device: importing settings doesn't change it.

## Look and display

- **Colours**: blue ink on white, with one orange for "now" (the now mark on the rail, the badge). The main tokens in `styles/common.css` are ink `#14228A`, rail blue `#3352F2` and now orange `#FF5B2E` on white `#FFFFFF`. The dark theme uses light ink `#E6EAFF`, rail `#7F95FF` and now `#FF7A4D` on `#0B0F26`.
- **Themes**: **Light** (default), **Dark**, or **System** (follows the system's dark mode when a page opens; it doesn't switch live). Applies to the popup, Snoozed tabs, Settings and Back on time pages.
- **Fonts**: Instrument Sans for text and Martian Mono for times and counts, bundled in `fonts/` under the SIL Open Font License and loaded from the extension itself. No page loads anything from a font service.
- **Icons and logo**: line icons drawn for Back at 9 (`icons/`), and a logo: the @ of B@9 drawn as a clock at nine (its stem is the minute hand, the hour hand points to 9, and the orange hub is "now"). They're generated by `tools/make_icons.py`.
- Text is English only. Dates use English names.
- Site icons: Chrome and Edge use the browser's own icon cache; Firefox uses Google's favicon service; local files get a file icon; unknown icons get a placeholder.
- Back at 9's pages are keyboard navigable (Tab, Enter, Escape closes dialogs and menus).

## Permissions

| Permission | Browsers | Used for |
|---|---|---|
| `tabs` | all | Read the title and address of tabs to snooze, close them, reopen them |
| `alarms` | all | Bring entries back on time; retry while offline |
| `storage` | all | Save entries and settings (local storage; also sync storage when [Sync](#sync) is on) |
| `notifications` | all | Back, snoozed, error and update notifications |
| `contextMenus` | all | The right-click menu |
| `idle` | all | Check for missed times when the computer is used again |
| `favicon` | Chrome, Edge | Site icons from the browser's cache |
| `offscreen` | Chrome, Edge | Play the chime, and check whether the browser is in dark mode (for the toolbar icon) |
| `downloads` (optional) | all | Save [automatic backups](#automatic-backups); asked for only when they're turned on |

`build.py` removes `favicon` and `offscreen` from the Firefox package. There are no host permissions and no content scripts: Back at 9 never reads page contents. `html/settings.html` is listed as web-accessible.

## Data and privacy

- Entries are stored under `snoozed` and settings under `snoozedOptions` in `storage.local`. With [Sync](#sync) on, waiting entries and settings are also copied to `storage.sync`, which the browser syncs through your browser account. Sync settings are in `syncConfig`, sync bookkeeping in `syncState`.
- No analytics, accounts or servers of Back at 9's own. The only network request Back at 9 makes itself is for site icons in Firefox: Google's favicon service receives the host name of each snoozed page when it's shown in the popup's rail, on Snoozed tabs or on the Back on time page. For a snoozed extension page this host name is that extension's internal ID. Fonts and icons are bundled, so nothing else is loaded from the network.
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
| Toolbar icon on dark themes | Set by the extension from the light or dark mode | Swapped by Firefox (`theme_icons`) |
| Idle check | When the computer becomes active | On every idle state change |
| Popup | – | Closes when you switch tabs |
| Shortcut settings | Link to `chrome://extensions/shortcuts` or `edge://extensions/shortcuts` | Steps for about:addons |
| Browser name in text | "Chrome" or "Edge" | "Firefox" |

**Safari**: the code still has Safari branches (no window or selection snoozing, the popup and Snoozed tabs ask the background to check for due tabs, shortcuts can't be set), and `docs/safari.md`, `safari.sh` and `instructions_safari.txt` explain how to build Back at 9 for Safari on your own Mac. Back at 9 isn't released for Safari and the Safari build hasn't been tested since the Manifest V3 move.

See also [compatibility.md](compatibility.md).

## Gaps and ideas

Everything in this section is a **candidate** for the maintainer to decide on, not a plan or a promise.

### Likely bugs

None known.

### Rough edges

- Changing the morning/evening time doesn't move existing one-off snoozes.
- `ftp:` is accepted but current browsers can't open FTP addresses.
- Shortcuts and the right-click menu only snooze single tabs, never windows or selections, and never repeat.
- The popup's hidden "Group" target and the unused Storage code in `settings.js` are dead code.
- The Snoozed tabs density choice is kept outside the settings, so Reset settings and export don't include it.
- The page and file names `nap-room.html`, `rise-and-shine.html` and the `nap-room` command still use the old names (renaming the command would drop shortcuts people have set).
- Automated tests (`tools/tests/chrome-tests.mjs`) cover only the week start, search words, where tabs come back and sync, and only in Chrome. Sync is tested with a second device simulated in the sync area, not with two real browsers.

### Missing features common in other tab snoozers

- **More snooze options**: custom options (delays, and a weekday at a time) came in 3.0.0. Still missing: renaming built-in options, "someday" at a random time, "later today", the order of right-click options, and custom options that repeat other than weekly (such as monthly on a date).
- **Edit a snoozed window's tabs**: remove tabs from a window or selection on Snoozed tabs, add the current tab to an existing entry from the popup ("Add to…"), and edit titles and addresses. Today you open the window, change it, snooze it again and remove the old entry. (Snoozz's unfinished Edit details dialog was removed in 3.0.0; it could only rename entries.)
- **Undo** right after snoozing: bring back what was closed and delete the entry. Considered and deferred (December 2026): a mistaken snooze is recovered in a few clicks from Snoozed tabs. If it's ever needed, the cheapest useful version is a "Snoozed X · Undo" line in the popup for a few minutes after a snooze.
- **Notification buttons**: "snooze again for 1 hour" on a "Back" notification. Considered and deferred (December 2026); Chrome and Edge only, as Firefox notifications have no buttons.
- **Bulk actions** on Snoozed tabs: select several entries to open, reschedule or remove; sort options; drag along the rail to reschedule.
- **Tab groups** (Chrome/Edge): snooze a tab group and restore it with its name and colour; the hidden "Group" target is a starting point.
- **Quiet hours / do not disturb**: hold returns during set hours or while in full-screen, and deliver them afterwards.
- **Pause all** snoozes (for a holiday).
- **Come back into a chosen window**: 3.0.0 brings tabs back to the window they came from while it's open. Still missing: picking a specific window when snoozing, and remembering a window across a browser restart (Firefox could, with `sessions.setWindowValue`; Chrome and Edge can't).
- **Statistics** kept locally (how many tabs snoozed, most snoozed sites).
- **Localisation** of the interface and date formats.
- Window/selection shortcuts.
