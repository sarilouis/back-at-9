# Store listings

Text and answers for the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO). Packages come from `python build.py`: the `chrome` zip goes to Chrome and Edge, the `firefox` zip to Firefox.

## Shared

**Name:** Back at 9 - Snooze Tabs & Windows for later

**Short description / summary**

Chrome and Edge show the manifest's `description` as the summary (Chrome allows 132 characters; this is 108). Changing it means changing `manifest.json`:

> Declutter your browser: snooze tabs and windows until you need them. A simple tab manager for too many tabs.

AMO has its own summary field, limited to 250 characters (this is 249):

> Declutter your browser: snooze tabs and windows until you need them. Pick a time (tonight, tomorrow morning, next week, your own date) or a repeating schedule, and Back at 9 reopens them automatically. A simple tab manager. No accounts, no tracking.

**Description:**

> Too many tabs open "for later"? Snooze them. Back at 9 closes a tab, a selection of tabs or a whole window, and reopens it automatically when you want it back.
>
> Think of it as a tab manager for pages you're not ready to close: a read-later list that reminds you at the right time, so you can declutter your tab bar without losing anything.
>
> **Snooze in two clicks**
> • Next startup, in an hour, this morning, this evening, tomorrow morning or evening, Saturday, next Monday, next week or next month
> • A time rail shows your snoozed tabs from today to later, and where this one lands
> • Add your own options, like "In 3 hours" or "Friday afternoon", and reorder or hide the rest
> • Or choose your own date and time
> • Set what "morning" and "evening" mean to you
> • Snooze from the toolbar, by right-clicking a link or page, or with keyboard shortcuts you set up
> • Find a snoozed tab from the address bar: type zz, a space, and a few words
>
> **Repeating snoozes**
> Bring a page back at every browser startup, every hour, every day, every morning or evening, every week or month, or on the weekdays or dates you choose. Pause and resume them any time.
>
> **Snoozed tabs**
> See everything you've snoozed on one timeline, in the order it comes back: today, tomorrow, this week, next week and later. Repeating snoozes and recent history sit beside it. Search and filter your tabs, open them early, change when they come back, duplicate them, or snooze them again.
>
> **Never miss a tab**
> Tabs that came due while your browser was closed open when it starts. After your computer wakes from sleep, Back at 9 waits for a network connection before reopening them. Snoozed windows come back in their own window, in the same order, with a page listing their tabs.
>
> **Your tabs stay yours**
> No accounts, no servers, no analytics. Snoozed tabs and settings are saved in your browser and leave it only if you export them yourself. (In Firefox, site icons are loaded from Google's favicon service, which receives only the site's domain name.)
>
> **And more**
> • Notifications when tabs are back, with an optional chime
> • A badge showing how many tabs are back today
> • Light, dark and system themes; 12- or 24-hour clock
> • Export and import your tabs and settings, with automatic backups
> • Works with private windows and Firefox reader view; snooze local files in Chrome and Edge
>
> Back at 9 is free and open source (GPLv3), based on Snoozz by Rohan Bhansali. Source code, changelog and bug reports: https://github.com/sarilouis/back-at-9

**Homepage:** https://github.com/sarilouis/back-at-9
**Support:** https://github.com/sarilouis/back-at-9/issues
**Privacy policy:** https://github.com/sarilouis/back-at-9/blob/main/docs/PRIVACY.md
**Language:** English. The listing in other languages is in [listings/](listings/), one file per language, to add in each store's localized listing fields.

**Images** (in this folder):

| File | Size | Used for |
|---|---|---|
| `screenshot-1-popup.png` … `screenshot-4-settings-dark.png` | 1280×800 | Screenshots, all three stores |
| `promo-tile-440x280.png` | 440×280 | Chrome small promo tile; Edge small promotional tile (optional) |
| `logo-300x300.png` | 300×300 | Edge store logo |
| `icons/ext-icon-128.png` (in the package) | 128×128 | Chrome store icon |

The screenshots and the promo tile come from `tools/store-screenshots/shoot-store.mjs`, which loads the built extension in headless Chrome with made-up snoozed tabs (`store-data.part`) and writes the images here. How to run it is at the top of the script.

## Chrome Web Store

**Category:** Productivity › Workflow & Planning

**Single purpose:**

> Back at 9 lets you close tabs and windows and have them reopen automatically at a time you choose.

**Permission justifications:**

| Permission | Justification |
|---|---|
| tabs | Reads the address and title of the tabs the user chooses to snooze, closes them, and reopens them at the chosen time. |
| alarms | Reopens snoozed tabs at the scheduled time, even when the service worker isn't running. |
| storage | Saves the user's snoozed tabs and settings locally. |
| notifications | Tells the user when a snoozed tab or window reopens. |
| contextMenus | Adds "Snooze" options to the right-click menu for links and pages. |
| idle | Checks for tabs that should have come back while the computer was asleep, as soon as it's in use again. |
| offscreen | Plays the optional notification chime, and checks whether the browser is in dark mode to show a lighter toolbar icon. A service worker can do neither. |
| favicon | Shows each snoozed site's icon from the browser's own icon cache. |
| downloads (optional) | Saves the user's automatic backups to their Downloads folder. Requested only when the user turns on automatic backups in settings. |

**Remote code:** No, I am not using remote code.

**Data usage:** tick nothing. Back at 9 doesn't collect or transmit any user data in Chrome: snoozed tabs stay in local storage and site icons come from the browser's cache. Then tick all three certifications (not sold, not used for unrelated purposes, not used for creditworthiness or lending).

## Microsoft Edge Add-ons

**Category:** Productivity

Edge asks for the same privacy policy URL. Use the same description, the screenshots, `logo-300x300.png` as the store logo, and optionally `promo-tile-440x280.png`. It has no separate permission justifications; mention in the notes for certification that the extension has no remote code and stores data locally only.

## Firefox Add-ons (AMO)

**Categories:** Tabs; Other

**License:** GNU General Public License v3.0

**Source code:** not needed. The package isn't minified or transpiled; it's the repository's files as they are. The `.min.js` files are third-party libraries. All four were changed here or in Snoozz, so none will match its published file byte for byte:

- `dayjs.min.js`: Day.js with its dayOfYear, relativeTime, weekOfYear and weekday plugins in one file. It's registered on `globalThis` instead of `window`, so it also runs in a service worker.
- `flatpickr.min.js`: flatpickr 4.6.9, trimmed and patched in Snoozz (smaller size, the week's first day, 24-hour time). It's registered on `globalThis`.
- `lozad.min.js`: lozad, with a fallback icon when an image fails to load.
- `BSF.min.js`: body-scroll-freezer, lightly adapted.

The fonts in `fonts/` (Instrument Sans and Martian Mono, SIL Open Font License) are loaded from the package; nothing is fetched from a font service.

**Data collection:** declared in the manifest as required "browsingActivity": site icons are loaded from Google's favicon service, which receives each snoozed site's domain name. Firefox shows this at install.

**Notes for reviewers:**

> Back at 9 is a fork of Snoozz (GPLv3). The package is built by build.py, which only copies files and adjusts the manifest per browser; nothing is minified. The background runs as event-page scripts in Firefox. Site icons come from https://www.google.com/s2/favicons (domain only), as declared in data_collection_permissions.

**Add-on ID:** `backat9@sarilouis`. It can't be changed after the first upload.
