<div align="center">
	<img src="store/logo-300x300.png" alt="Pillowtab logo" width="120">
	<h1>Pillowtab</h1>
	<p><strong>Snooze tabs and windows now. They reopen on their own, right when you need them.</strong></p>
	<p>A free, open-source browser extension for Chrome, Edge and Firefox.</p>
</div>

<p align="center">
	<img src="store/screenshot-1-popup.png" alt="The Pillowtab popup, with snooze options from On Next Startup to Next Month" width="720">
</p>

Too many tabs open "for later"? Put them to sleep. Pillowtab closes a tab, a few selected tabs or a whole window, and brings them back automatically at the time you choose: in an hour, this evening, next Monday, or every Friday morning.

Pillowtab is based on [Snoozz](https://github.com/rohanb10/snoozz-tab-snoozing) by Rohan Bhansali, which is no longer maintained.

## Features

- **Snooze in two clicks**: a tab, the tabs you've selected, or a whole window
- **Ready-made times**: next browser startup, in one hour, this morning, this evening, tomorrow morning or evening, Saturday, next Monday, next week, next month
- **Your own options**: reorder or hide the ready-made times and add your own, like "In 3 hours" or "Friday afternoon"
- **Your own time**: pick any date and time, with quick +5 minutes / +1 hour / +1 day buttons
- **Repeating snoozes**: every startup, hourly, daily, every morning or evening, weekly, monthly, or on the weekdays or dates of the month you choose; pause and resume them any time
- **Your morning and evening**: set what "morning" and "evening" mean to you
- **Faster ways to snooze**: right-click a link or the page (or a tab, in Firefox), or set keyboard shortcuts for any snooze time
- **The nap room**: everything that's sleeping, grouped by when it wakes, plus a history of what's woken. Search and filter it, wake tabs early, change their wake-up time, duplicate them, or snooze them again
- **Search from the address bar**: type `zz`, a space and a few words to find a snoozed tab and open it
- **Wake-up notifications**, with an optional chime, and a badge counting today's wake-ups
- **Nothing missed**: tabs that came due while your browser was closed open when it starts again, and after your computer wakes from sleep Pillowtab waits for a network connection before opening them
- **Private windows**, Firefox reader view, and local files and browser pages like settings or history (Chrome and Edge)
- **Light, dark or system theme**, 12- or 24-hour clock
- **Export and import** your tabs and settings, with optional automatic backups; Pillowtab can also import tabs exported from Snoozz, or a list of addresses
- **No tracking**: no accounts, no servers, no analytics

For an exact description of every feature, see [docs/features.md](docs/features.md).

<table>
	<tr>
		<td><img src="store/screenshot-2-nap-room.png" alt="The nap room, listing sleeping tabs grouped by when they wake up"></td>
		<td><img src="store/screenshot-3-nap-room-dark.png" alt="The nap room in the dark theme"></td>
	</tr>
	<tr>
		<td align="center">The nap room</td>
		<td align="center">Dark theme</td>
	</tr>
</table>

## Install

| Browser | Get it |
|---|---|
| Chrome | Chrome Web Store: *link coming soon* <!-- TODO: add the Chrome Web Store link after the first release --> |
| Microsoft Edge | Edge Add-ons: *link coming soon* <!-- TODO: add the Edge Add-ons link after the first release --> |
| Firefox (140 or later) | Firefox Add-ons: *link coming soon* <!-- TODO: add the addons.mozilla.org link after the first release --> |

Until then, you can [load it from source](#load-without-building).

After installing, pin Pillowtab to your toolbar: click the Extensions (puzzle piece) button and pin Pillowtab.

## How to use it

1. **Open the tab you want to put away** and click the Pillowtab icon.
2. **Choose what to snooze**: *This Tab*, the whole *Window*, or the *Selected* tabs (Ctrl- or Shift-click tabs first to select several).
3. **Choose when** it should come back. Tick *Repeat* for a schedule, or *Choose your own time* for a specific date. The tab closes.
4. **It reopens by itself** at that time, with a notification. Snoozed windows come back in a new window.
5. **Open the nap room** ("See Sleeping Tabs" in the popup) to see, search or change everything that's sleeping.

Tips:

- In the popup, press the number keys 1 to 0 to pick a time, T / W / S to switch between tab, window and selection, C for a custom time and R for repeat.
- Right-click any link to snooze it without opening it, or anywhere else on the page to snooze the page. Choose which times appear in the menu in Settings.
- Set keyboard shortcuts on `chrome://extensions/shortcuts` (Chrome), `edge://extensions/shortcuts` (Edge) or about:addons › gear icon › Manage Extension Shortcuts (Firefox). None are set by default.
- To snooze tabs in private windows, allow Pillowtab in private windows in your browser's extension settings.

<p align="center">
	<img src="store/screenshot-4-settings-dark.png" alt="Pillowtab settings in the dark theme" width="720">
</p>

## Privacy

Pillowtab doesn't collect or send any data about you or your tabs. Your snoozed tabs and settings are saved in your browser and leave it only if you export them yourself. The one exception is site icons in Firefox, which are loaded from Google's favicon service using the site's domain name; Chrome and Edge use the browser's own icon cache. Read the full [privacy policy](docs/PRIVACY.md).

## Building from source

Run `python build.py` (Python 3, nothing else to install). It creates two packages in `build/`:

- `pillowtab-<version>-chrome.zip` for the Chrome Web Store and Microsoft Edge Add-ons
- `pillowtab-<version>-firefox.zip` for Firefox Add-ons

The code isn't minified, so the packages contain exactly the files in this repository. The build only adjusts the manifest for each browser: Chrome and Edge get the service worker, Firefox gets the background scripts without the `favicon` and `offscreen` permissions.

### Load without building

To load Pillowtab without building, load this folder as an unpacked extension (Chrome: `chrome://extensions`, Edge: `edge://extensions`, with Developer mode on) or a temporary add-on (Firefox: `about:debugging` › This Firefox › Load Temporary Add-on, then pick `manifest.json`).

### Icons and sound

`tools/` has the scripts that generate the icons and the notification sound:

- The icons and logo were drawn for Pillowtab and are generated by `tools/make_icons.py`. To change them, edit that script, run it, then run `tools/render_logo.py` to update the PNG toolbar icons (needs Pillow and Chrome, Chromium or Edge).
- `tools/make_sound.py` generates the notification chime, `sounds/chime.mp3` (needs ffmpeg).

### Project layout

| Path | What it is |
|---|---|
| `manifest.json` | The extension manifest (Manifest V3) |
| `scripts/common.js` | Shared logic: storage, snooze times, waking, helpers |
| `scripts/background.js` | Alarms, right-click menu, keyboard shortcuts, notifications |
| `scripts/service-worker.js` | Background entry point for Chrome and Edge |
| `html/popup.html`, `scripts/popup.js` | The toolbar popup |
| `html/nap-room.html`, `scripts/nap_room.js` | The nap room |
| `html/settings.html`, `scripts/settings.js` | Settings |
| `html/rise-and-shine.html`, `scripts/rise.js` | The page shown when a window wakes up |
| `docs/` | [Features](docs/features.md), [changelog](docs/changelog.md), [privacy](docs/PRIVACY.md), [browser compatibility](docs/compatibility.md) |
| `store/` | Store listing text and images |

See the [changelog](docs/changelog.md) for what's changed.

## Contributing and bug reports

Found a bug or have an idea? [Open an issue](https://github.com/sarilouis/pillowtab/issues). For bugs, please say which browser and version you use, what you did, what you expected and what happened instead. A screenshot and any errors from the extension's console help a lot (on your browser's extensions page, open Pillowtab's service worker or background page to see them).

Pull requests are welcome. Please keep changes focused, test them in Chrome or Edge and in Firefox, and describe what you changed and why.

## Colours

Orange: `#F3B845` | Pink: `#DF4E76`

## License

Pillowtab is licensed under the [GNU GPLv3](LICENSE).

It is a modified version of Snoozz, copyright Rohan Bhansali, also licensed under the GNU GPLv3. The commit history records every change made since the fork.
