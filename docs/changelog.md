# Changelog

## Back at 9

### Unreleased

**Coming back**
- When a tab can't go back to the window it came from, or you chose The window you're using, it opens in the window you used last, even while you're in another app. It could open in the most recently opened window instead. Whole windows and Back at 9's own pages follow the same rule

**Choose a time**
- Clicking a day in the calendar works again. The day was marked, but the time to come back stayed the same: Snooze stayed off, or used the day chosen before

### 3.2.0

**Choose a time**
- New layout: the day on the left, the time on the right, each with its own + and − buttons, and the result (with how long from now) and Snooze along the bottom. Repeat on your own schedule has the same layout
- It opens on the current time, and Snooze turns on once you change the day or the time. Same time as now is gone, since that's where it starts
- A typed time that has already passed is kept, with a link to make it tomorrow, instead of going back to now
- Morning, Afternoon and Evening pick tomorrow once they've passed today
- Keyboard: a complete hour moves on to the minutes, A and P work from the hour and minutes, and each set of buttons is one Tab stop with the arrow keys inside

### 3.1.1

**Back on time**
- No more sideways scrolling when a tab has a long title. The title is cut off to fit, and shown in full when you hover it
- Each tab is one line, so a big window fits on far less of the page, and Close this page is at the top beside Open Snoozed tabs

**Choose a time**
- −1 day, −1 hr, −5 min, +5 min, +1 hr and +1 day are back, under the calendar
- It opens with the hour selected, ready to type, and Tab goes from the hour to the minutes to am/pm (Space, the arrows, or A and P change it). The clock was left out of the Tab order before

### 3.1.0

**Languages**
- Back at 9 follows your browser's language: Arabic, Chinese (Simplified and Traditional), Dutch, French, German, Indonesian, Italian, Japanese, Korean, Polish, Portuguese (Brazil), Russian, Spanish, Turkish, Ukrainian and Vietnamese, as well as English. Anything else is shown in English. Dates, times and plurals follow the language too
- Right-to-left languages lay the pages out right to left; the time rail and other timelines still run left to right
- New installs start with the clock (12 or 24 hours) and the first day of the week of your browser's language. Existing settings don't change, and both are in Settings › Appearance
- The store listings are translated too ([translating](translating.md) explains how to correct or add a language)

**Popup**
- The options are bigger tiles in two columns, numbered down each column so they still read in time order, without icons. The popup is wider and less crowded
- The arrow keys move between the options, Choose a time and Repeat. Shift with the up and down arrows now changes Morning / Evening / Current time
- In Choose a time, the Snooze button is bigger and sits under the clock, with the chosen day and time above it. The picker opens on exactly 24 hours from now, so Snooze works straight away, and Enter snoozes from anywhere in it. The +/− 5 min, 1 hr and 1 day buttons are replaced by Same time as now, Morning, Afternoon and Evening (in Repeat on your own schedule too, instead of Morning, Now, Evening and Reset), and the arrow keys move between calendar days, in Monthly repeats too
- No more counts in the popup: the small numbers by the options and on the rail's stacks, the note about other tabs coming back at the same time, and "N back today" are gone
- Snoozed tabs is a button in the middle of the footer
- Selected, when it can't be used, is faded instead of struck through, and says why when you hover it

### 3.0.0

**The redesign**
- A new look: blue ink on white with one orange for "now", in light and dark themes. New line icons, a new logo (the @ of B@9 drawn as a clock at nine), with a lighter toolbar icon on dark browser themes, and an orange toolbar badge. Times are written with an @, like the name: "back tomorrow @ 9:00 am"
- Bundled fonts, Instrument Sans and Martian Mono (SIL Open Font License), loaded from the extension itself, never from the web
- New words: the nap room is now Snoozed tabs, the rise and shine page is now Back on time, and tabs come "back" instead of waking up. The "Open Snoozed tabs" shortcut and the "Snoozed" filter follow
- The time rail: Today, Tomorrow, This week, Next week and Later on one line, with your snoozed tabs on it. In the popup it shows where the tab you're snoozing lands, and says when it lands with others
- Popup: a tab strip showing what you're snoozing, numbered options with their times and how many tabs already come back then, a Repeat switch, a confirmation that shows the tab landing on the rail, and a keyboard shortcuts panel
- Snoozed tabs: a "Next back" header with counts, an overview rail, and a timeline grouped Due now, Next startup, Today, Tomorrow, This week, Next week and Later. Tabs that come back at the same time are printed under one time with "Show N more"; Later folds into a calendar strip; compact or comfortable rows; repeating snoozes and recent history in a side column; repeats of the same page fold together in history; tidier titles (display only)
- Settings: Your day, a ruler with draggable morning and evening times; segmented buttons; the snooze options editor always open; the right-click options with their times; a table of every keyboard shortcut; a Play chime button; notices for copying and importing at the bottom of the page
- Back on time: "Back on time.", "Back early." or "Back.", with a timeline from when the window was snoozed to when it came back, and its tabs
- Clearer notifications: "Back: <title>" and "Window back: 5 tabs from 3 different websites", with when it was snoozed; "Snoozed until tomorrow at 9:00 am"; and plain messages for pages, links and times that can't be snoozed
- Removed the old gradient script, the keys images, checkbox.css and clock.css

**Import, export and backups**
- Import shows what a file holds before anything changes: tabs to add, update or skip, a choice for snoozed tabs that should have come back already (in an hour, one at a time, or now), and settings are replaced only if you tick the box
- Export lets you choose snoozed tabs, history and settings, as a backup file (`.json`) or a readable page of links
- Snooze a list of links: paste them, or import a text file or a bookmarks export
- Automatic daily or weekly backups to Downloads › Back at 9 backups, keeping the 5 newest (asks for the downloads permission when turned on)
- Drop a file on the settings page to import it
- Imported addresses are checked like snoozed ones, history older than the history setting isn't imported only to be removed, and notices say what was wrong with a file

**Coming back**
- Tabs and selections come back to the window they were snoozed from, while it's still open. Settings › Coming back › Where tabs come back can also send them to the window you're using, or to a new window (shared by everything coming back at once)
- "Week starts on" now decides where This week and Next week begin on Snoozed tabs and the rail, and the order of weekdays in repeating entries and custom options. Saturday and Next Monday still mean the coming one, and weekly repeats come back on their weekday whatever the week start
- Search understands the new words: "due", "on time", "early", "back" and "removed", as well as Snoozz's old ones

**Sync**
- Settings › Sync shares your snoozed tabs and settings between your browsers, through the browser's own sync (your Google, Microsoft or Mozilla account). No Back at 9 server. Off until you turn it on, in each browser
- Bring tabs back on the device you're using (the one used most recently; a tab due while you're away waits for the first one you use), or on all your devices
- History and private-window snoozes stay on each device; automatic backups stay a per-device setting
- Snoozed tabs says which device a snooze came from. Big windows are split to fit the browser's limits; a snooze that doesn't fit the 100 KB the browser allows stays on its device and says "not synced", and Settings shows the space used
- Turn off and remove deletes the synced copy and keeps your snoozes

**Also in 3.0.0**
- Renamed to Back at 9
- The Safari build instructions and script build Back at 9 (still unreleased and untested for Safari)
- Chrome and Edge show site icons from the browser's own cache instead of Google's favicon service
- New notification chime
- Shows "Edge" instead of "Chrome" in Edge
- Moved to Manifest V3, which Chrome and Edge now require. Firefox and Safari keep a background page; Chrome and Edge use a service worker, with the notification sound played from an offscreen document
- Removed usage data collection and the snoozz.me install and uninstall pages
- New icons and logo, replacing the third-party icons Snoozz used; removed icon themes
- Notifications use a PNG icon, which every browser can show
- Merged the last Snoozz changes, including private-window support
- Fixed waking a private tab when no private window is open
- Fixed clicking a wake-up notification for a window or a selection
- Only allows snoozing pages the browser can reopen (Firefox can't reopen local files). Chrome and Edge can now snooze their own pages, like settings or history
- Faster Snoozed tabs search that starts from the first letter, matches words in any order, highlights matches, opens windows to show the matching tabs, has filters (Snoozed, Repeating, Windows, History, or a site: click its icon), and has keys: / or Ctrl+F to search, arrows to move, Enter to open, Escape to clear
- Search snoozed tabs from the address bar: type zz, a space and a few words
- Snooze the current page from the right-click menu in Chrome and Edge too
- Snoozing a window keeps tabs that can't be snoozed open instead of closing them with the window
- On a Saturday, "Saturday" means next Saturday
- Windows and selected tabs snoozed from a private window reopen in a private window, without an extra blank tab; Back at 9's own pages and normal tabs never open in a private window
- Monthly repeats on the 29th to 31st wake on the last day of shorter months
- Your own snooze options: in Settings, reorder or hide the popup's options and add your own, like "In 3 hours" or "Friday afternoon". Custom options can go on the right-click menu and have keyboard shortcuts
- Many bug fixes: daylight-saving times, New Year on the Snoozed tabs page, right-click menu settings not saving, importing old Snoozz exports, startup snoozes waking when the extension updates, and more

### Changes made in the MY Snoozz fork (2.5.2 to 2.5.8)
- Export and import now include settings
- Snooze Firefox tabs shown in reader view, and Edge reader-mode tabs
- Keyboard shortcut numbers in the popup labels
- Fixed repeating monthly snoozes on days some months don't have
- Better Firefox detection
- Site icons from Google's favicon service
- The "tab is now napping" notification follows your notification setting

## Snoozz (by Rohan Bhansali)

### Changes
**May 2022**
#### 2.5.1
- New Theme - Hats
- Notification Sounds
- Incognito / Private Browser Support
- Local File Support (Blink browsers only)

**October 2021**
#### 2.5
- Recurring Snooze Times!
- Duplicate Sleeping Tabs
- Selected Tabs grouped together
- Keyboard Shortcuts in the Popup
- Hide sections in the Nap Room
- Snooze other extension / add-on pages
- "System" option for selecting a dark/light theme

**June 2021**
#### 2.4.4.3
- Start sending snooze times to analytics server

#### 2.4.4.2
- New setting to specify what day the week starts on
- Fix keyboard navigation in the popup (inlcuding new morning/evening/now dropdowns)
- Fix missing "Mon", "Tue" etc in the popup calendar

#### 2.4.4
- Use minutes in your 'Morning' and 'Evening' times (Can set as 8:45am instead of 9:00am)
- Choose 'Morning', 'Evening' or 'Now' times directly from the Snoozz popup, right click menu, and key bindings
- Update Animal icons to be more consistent
- Snoozz will now wait for a network connection before reopening tabs after your device wakes up

#### 2.4.3
- Enable / Disable notifications from the settings page
- Stop saving favicons in storage and lazily fetch them instead via DuckDuckGo when displaying in the Nap Room
- Count selected choices and display data publicly on [Snoozz Stats](https://snoozz.me/stats.html)
- Reduce overall file size

**May 2021**
#### 2.4.2.1
- Bug fixes in the Nap Room

#### 2.4.2 
- Introducing Icon Themes - Starting with a shiny new Animal theme. Change your theme on the Settings page.
- Setting to choose between 12 Hour / 24 Hour time formats
- Open links from the Nap Room without waking up a tab
- Bug fixes on the Rise and Shine page

#### 2.4.1 
- show number of search results in the nap room
- misc ui related fixes

#### 2.4.0
- Edit Snoozz times for sleeping tabs 🎉
- Snooze Again for awoken tabs
- New Date and Time picker for custom snooze time selection
- Snooze selected tabs (and a new UI for selecting snooze targets)
- New options: "One Hour From Now" and "On Next Startup"
- Change "Dashboard" to "Nap Room"
- Export and Smart Import tabs to use across different devices (No duplicates, the most recently updated tab will be saved to your device)

**January 2021**
#### 2.3.3
- Make entire extension keyboard navigable
- Improve dashboard performance
- Change notification click actions

**November 2020**
#### 2.3.2.1 and 2.3.2.2
- Critical bug hotfixes released within 24 hours of 2.3.2

#### 2.3.2
- Multiple tabs/windows waking up bug fix 🤞
- Confirmation when changing history setting
snooze in background hotfix

#### 2.3.1
- Dark mode 🌚
- Visualise available storage on the settings page
- Add option to select time as "now" for [monday, weekend, next-week, next-month]
- Webkit specific changes. [See how](https://github.com/rohanb10/snoozz-tab-snoozing/blob/master/docs/safari.md) to build for Safari (not distributed through app store)

**October 2020**
#### 2.3.0
- First release on Microsoft Edge 🎉
- Add Search to the Dashboard -> `urls | titles | snooze date | wake up date | day of week | month | relative time | snoozz state`
- Add live clock css/js animation to the Dashboard when no tabs are found.
- Onboarding instructions UI on the Dashboard (shown when no tabs in storage).
- Change copy on settings page to make easier to comprehend.
- Tabs opening twice and other misc bug fixes.
- Firefox popup "choose your own time" style changes.

#### 2.2.0
- Keyboard Shortcuts
- Add setting to change default time for [monday, weekend, next-week, next-month] from morning to evening
- Bug fixes, minor UI adjustments

#### 2.1.2
- Change the Snoozz logo font (Slightly modified version of Bungee by [David Jonathan Ross](https://djr.com/))
- Make use of the Idle API for more reliable waking up of tabs and windows
- Allow UI animation when closing a popup to be customised in the settings menu
- Show snoozz contextmenu when clicking on a tab in the tab bar (FF only)
- Show icons in contextmenu and disable icons that are invalid (FF only)
- Restructure files in repository

**September 2020**
#### 2.1.1
- Fix trailing span on the rise and shine page

#### 2.1.0
- Firefox Specific Changes
- Make setting/getting options more secure and efficient

#### 2.0.0
- Major rewrite of almost the entire codebase
- Ability to snooze entire windows
- Transition from native JS dates to the lightweight Day.js library.
- Context menu snoozing
- Support for pinned tabs
- Make the choices in the popup modular so they can be used for editing UI in the future
- More reliable history purging
- Ability to manually wake up a tab at any time.
- Convert all settings into select menus for better reliability


**August 2020**
#### 1.3.0
- Add right click option for snoozing
- Change unknown tab icon
- Fix history not clearing on dashboard


**July 2020**
#### 1.2.1
- Merge firefox and chrome codebases into one

#### 1.2.0
- Migrate extension to firefox
- Refresh dashboard in background if any tabs are snoozed / woken up

#### 1.1.1
- Prevent multiple instances of settings/dashboard page from being open in one window

#### 1.1.0
- Add ability to change (or disable) the number icon on the toolbar

#### 1.0.2
- Fix notification bug when reopening tab

#### 1.0.2
- Fix option to change history deletion duration 

#### 1.0.1
- Fix error on startup with no settings initialized in local storage