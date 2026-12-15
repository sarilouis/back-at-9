# Browser compatibility

Back at 9 is released for Chrome, Microsoft Edge and Firefox. Chrome and Edge are both built on Chromium, so they behave the same apart from their names. Safari isn't released: the code still has Safari-specific branches from Snoozz, but the Safari build hasn't been tested since the move to Manifest V3. The Safari column shows what the code intends, not tested behaviour.

Minimum versions: Firefox 140, Chrome and Edge 116 (both set in the manifest).

| Feature | Chrome | Edge | Firefox | Safari (unreleased) |
|-|:-:|:-:|:-:|:-:|
| **Snoozing** |  |  |  |  |
| Snooze tabs | ✓ | ✓ | ✓ | ✓ |
| Snooze windows | ✓ | ✓ | ✓ |  |
| Snooze selected tabs | ✓ | ✓ | ✓ |  |
| Repeating snoozes | ✓ | ✓ | ✓ | ✓ |
| Snooze local files (`file://`) | ✓ | ✓ |  |  |
| Snooze the browser's own pages (settings, history…) | ✓ | ✓ |  |  |
| Snooze reader view pages |  | ✓ (`read://`, see note) | ✓ (`about:reader`) |  |
| Snooze in private windows | ✓ | ✓ | ✓ |  |
| Tabs come back to the window they came from | ✓ | ✓ | ✓ |  |
| **Right-click menu** |  |  |  |  |
| Snooze links | ✓ | ✓ | ✓ | ✓ |
| Snooze the current page | ✓ | ✓ | ✓ |  |
| Snooze tabs from the tab strip |  |  | ✓ |  |
| Grey out times that have passed |  |  | ✓ |  |
| Icons next to snooze times |  |  | ✓ |  |
| **Address bar search** (`zz`) | ✓ | ✓ | ✓ |  |
| **Keyboard shortcuts** |  |  |  |  |
| Snooze the current tab with a shortcut | ✓ | ✓ | ✓ |  |
| Open the popup or nap room with a shortcut | ✓ | ✓ | ✓ |  |
| **Popup** |  |  |  |  |
| Choose a snooze time | ✓ | ✓ | ✓ | ✓ |
| Disable options that can't be used | ✓ | ✓ | ✓ | ✓ |
| Date and time picker for custom times | ✓ | ✓ | ✓ | ✓ |
| Keyboard keys inside the popup | ✓ | ✓ | ✓ | ✓ |
| **Nap room** |  |  |  |  |
| View sleeping and woken tabs | ✓ | ✓ | ✓ | ✓ |
| Edit wake-up times, duplicate, pause repeating snoozes | ✓ | ✓ | ✓ | ✓ |
| Wake tabs manually or remove them | ✓ | ✓ | ✓ | ✓ |
| Search by title, address, date, time and state | ✓ | ✓ | ✓ | ✓ |
| **Settings** |  |  |  |  |
| Show currently set keyboard shortcuts | ✓ | ✓ | ✓ |  |
| Light, dark and system themes | ✓ | ✓ | ✓ | ✓ |
| Export and import data | ✓ | ✓ | ✓ | ✓ |
| Sync snoozed tabs and settings between devices (same browser, through its own account) | ✓ | ✓ | ✓ |  |
| **Sleeping** |  |  |  |  |
| Save the title and address of each tab | ✓ | ✓ | ✓ | ✓ |
| Save the pinned state of a tab | ✓ | ✓ | ✓ | ✓ |
| Keep the order of tabs when snoozing a window | ✓ | ✓ | ✓ |  |
| Site icons from the browser's own cache (nothing sent online) | ✓ | ✓ |  |  |
| Site icons from Google's favicon service |  |  | ✓ | ✓ |
| **Waking up** |  |  |  |  |
| Wake tabs while the browser is open | ✓ | ✓ | ✓ | ✓ |
| Wake overdue tabs when the browser starts | ✓ | ✓ | ✓ |  |
| Check again when the computer comes back from sleep (idle API) | ✓ | ✓ | ✓ |  |
| **Notifications** |  |  |  |  |
| Notify when tabs or windows wake up automatically | ✓ | ✓ | ✓ |  |
| Notify when snoozing with the right-click menu or a shortcut | ✓ | ✓ | ✓ |  |
| Notification chime | ✓ | ✓ | ✓ |  |

Notes:

- **Sync**: uses the browser's own sync storage, so it only works between browsers of the same kind (Chrome with Chrome, Edge with Edge, Firefox with Firefox), signed in with sync on and extensions included. Safari offers the same storage but doesn't sync it between devices, so the setting is hidden there. Only tested in Chrome, with a second device simulated.

- **Reader view in Edge**: Edge's `read://` addresses are accepted for snoozing, but Back at 9 doesn't convert them back to the original page when they wake, so it's untested whether they reopen correctly. Firefox's `about:reader` pages reopen as the original page.
- **Waking after sleep**: Chrome and Edge check again when the idle state becomes "active"; Firefox checks on every idle state change. In all three, alarms that were due during sleep also fire when the computer wakes.
- **Private windows**: tabs, windows and selections snoozed from a private window reopen in a private window. A snoozed private window doesn't get the rise and shine page. See [features.md](features.md#this-tab-window-and-selected-tabs).
- **Storage usage display**: the Settings page used to show used and available storage. That section is now hidden in all browsers.

For the full list of differences, see [features.md](features.md#browser-differences).
