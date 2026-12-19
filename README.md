<div align="center">
	<img src="store/logo-300x300.png" alt="Back at 9 logo: an @ sign drawn as a clock at nine" width="120">
	<h1>Back at 9</h1>
	<p><strong>Snooze tabs and windows now. They reopen on their own, right when you need them.</strong></p>
	<p>A free, open-source browser extension for Chrome, Edge and Firefox.</p>
</div>

<p align="center">
	<img src="store/screenshot-1-popup.png" alt="The Back at 9 popup, with the time rail and snooze options from On next startup to Next month" width="720">
</p>

Too many tabs open "for later"? Snooze them. Back at 9 closes a tab, a few selected tabs or a whole window, and brings them back automatically at the time you choose: in an hour, this evening, next Monday, or every Friday morning.

Back at 9 is based on [Snoozz](https://github.com/rohanb10/snoozz-tab-snoozing) by Rohan Bhansali, which is no longer maintained.

## Features

- **Snooze in two clicks**: a tab, the tabs you've selected, or a whole window
- **See where it lands**: a time rail (Today, Tomorrow, This week, Next week, Later) shows your snoozed tabs and where this one goes, and tells you when it lands with others
- **Ready-made times**: next browser startup, in one hour, this morning, this evening, tomorrow morning or evening, Saturday, next Monday, next week, next month
- **Your own options**: reorder or hide the ready-made times and add your own, like "In 3 hours" or "Friday afternoon"
- **Your own time**: pick any date and time, with quick +5 minutes / +1 hour / +1 day buttons
- **Repeating snoozes**: every startup, hourly, daily, every morning or evening, weekly, monthly, or on the weekdays or dates of the month you choose; pause and resume them any time
- **Your morning and evening**: set what "morning" and "evening" mean to you
- **Faster ways to snooze**: right-click a link or the page (or a tab, in Firefox), or set keyboard shortcuts for any snooze time
- **Snoozed tabs**: everything you've snoozed on one timeline, in the order it comes back (Due now, Next startup, Today, Tomorrow, This week, Next week, Later), with repeating snoozes and recent history beside it. Search and filter it, open tabs early, change when they come back, duplicate them, or snooze them again
- **Search from the address bar**: type `zz`, a space and a few words to find a snoozed tab and open it
- **Notifications** when tabs are back, with an optional chime, and a badge counting what's back today
- **Nothing missed**: tabs that came due while your browser was closed open when it starts again, and after your computer wakes from sleep Back at 9 waits for a network connection before opening them
- **Private windows**, Firefox reader view, and local files and browser pages like settings or history (Chrome and Edge)
- **Light, dark or system theme**, 12- or 24-hour clock, and fonts bundled with the extension (nothing loaded from the web)
- **Export and import** your tabs and settings, with optional automatic backups; Back at 9 can also import tabs exported from Snoozz, or a list of links
- **No tracking**: no accounts, no servers, no analytics

For an exact description of every feature, see [docs/features.md](docs/features.md).

<table>
	<tr>
		<td><img src="store/screenshot-2-snoozed-tabs.png" alt="Snoozed tabs, listing snoozed tabs on a timeline in the order they come back"></td>
		<td><img src="store/screenshot-3-snoozed-tabs-dark.png" alt="Snoozed tabs in the dark theme"></td>
	</tr>
	<tr>
		<td align="center">Snoozed tabs</td>
		<td align="center">Dark theme</td>
	</tr>
</table>

## Install

| Browser | Get it |
|---|---|
| Chrome | Not on the Chrome Web Store. Download `back-at-9-<version>-chrome.zip` from the [latest release](https://github.com/sarilouis/back-at-9/releases/latest), unzip it, then at `chrome://extensions` turn on Developer mode, click **Load unpacked** and pick the unzipped folder. It doesn't update itself: repeat with each new release. |
| Microsoft Edge | [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/bofhgeejnaoegifgfpphpkclchigcpfl) |
| Firefox (140 or later) | [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/back-at-9/) |

After installing, pin Back at 9 to your toolbar: click the Extensions (puzzle piece) button and pin Back at 9.

## How to use it

1. **Open the tab you want to put away** and click the Back at 9 icon.
2. **Choose what to snooze**: *This tab*, the whole *Window*, or the *Selected* tabs (Ctrl- or Shift-click tabs first to select several).
3. **Choose when** it should come back. The rail shows where it lands. Turn on *Repeat* for a schedule, or *Choose a time* for a specific date. The tab closes.
4. **It's back by itself** at that time, with a notification. Snoozed windows come back in a new window, with a Back on time page listing their tabs.
5. **Open Snoozed tabs** (the button at the bottom of the popup) to see, search or change everything you've snoozed.

Tips:

- In the popup, press the number keys 1 to 0 to pick a time, T / W / S to switch between tab, window and selection, C for a custom time and R for repeat. Hover the keyboard icon to see them all.
- On Snoozed tabs, press / to search, the arrow keys to move through the results, Enter to open one and Escape to clear.
- Right-click any link to snooze it without opening it, or anywhere else on the page to snooze the page. Choose which times appear in the menu in Settings.
- Set keyboard shortcuts on `chrome://extensions/shortcuts` (Chrome), `edge://extensions/shortcuts` (Edge) or about:addons › gear icon › Manage Extension Shortcuts (Firefox). None are set by default.
- To snooze tabs in private windows, allow Back at 9 in private windows in your browser's extension settings.

### Coming from Snoozz?

1. In Snoozz, open Settings and export your tabs.
2. Turn Snoozz off in your browser's extension settings. If both are on, both will bring your tabs back and each one opens twice.
3. In Back at 9, open Settings › History and data › **Import** and choose the file. You'll see what it holds before anything changes. Tick *Replace my settings* to bring your Snoozz settings too.
4. Set your keyboard shortcuts again (see the tips above). Browsers keep shortcuts per extension, so the ones you set for Snoozz don't carry over. The commands have the same names as in Snoozz.
5. Once everything is back where you expect, remove Snoozz.

<p align="center">
	<img src="store/screenshot-4-settings-dark.png" alt="Back at 9 settings in the dark theme" width="720">
</p>

## Privacy

Back at 9 doesn't collect or send any data about you or your tabs. Your snoozed tabs and settings are saved in your browser and leave it only if you export them yourself. The one exception is site icons in Firefox, which are loaded from Google's favicon service using the site's domain name; Chrome and Edge use the browser's own icon cache. Read the full [privacy policy](docs/PRIVACY.md).

## Building from source

Run `python build.py` (Python 3, nothing else to install). It creates two packages in `build/`:

- `back-at-9-<version>-chrome.zip` for the Chrome Web Store and Microsoft Edge Add-ons
- `back-at-9-<version>-firefox.zip` for Firefox Add-ons

The code isn't minified, so the packages contain exactly the files in this repository. The build only adjusts the manifest for each browser: Chrome and Edge get the service worker, Firefox gets the background scripts without the `favicon` and `offscreen` permissions, and the lighter toolbar icon for dark themes (`theme_icons`).

### Load without building

To load Back at 9 without building, load this folder as an unpacked extension (Chrome: `chrome://extensions`, Edge: `edge://extensions`, with Developer mode on) or a temporary add-on (Firefox: `about:debugging` › This Firefox › Load Temporary Add-on, then pick `manifest.json`).

### Tests

```
node --test "tools/tests/unit/*.test.mjs"
python -m unittest discover -s tools/tests -p "test_*.py"
```

The unit tests (`tools/tests/unit/`) load the extension's scripts as they are into a sandbox with an in-memory `chrome.*` and a stopped clock, and check snooze times, custom options and repeats, search, the time rail, bringing tabs back, and sync between two devices sharing one sync area. They take under a second and need Node 22 or later, nothing else. `harness.mjs` explains how to write one. The build tests check the packages `build.py` makes: each browser's manifest, and that every file the manifest and the pages point to is in the package.

```
node tools/tests/chrome-tests.mjs
```

builds the Chrome package, loads it into headless Chrome with a throwaway profile, and checks the week start, search words, where tabs come back and sync, then opens every page to look for errors. It takes about a minute and needs Node 22 or later, Python 3 and Chrome (found at its usual place, or pass its path or set `CHROME`). It prints a line per check and exits with 1 if one fails. `CHROME_LANG=de` runs Chrome in another language (the default is `en-US`); some checks expect English day names, so expect those to fail. It doesn't cover Firefox; try changes there by hand with `about:debugging`.

### Continuous integration and releases

Every push to `main` and every pull request runs [CI](.github/workflows/ci.yml): the unit tests (on Linux and Windows, in two time zones), the build tests, Mozilla's `web-ext lint` on the Firefox package, and the end-to-end tests in headless Chrome. Each run keeps the built packages as an artifact, so a pull request can be tried without building it.

To release, set the version in `manifest.json`, change its changelog heading from `### 3.0.0 (unreleased)` to `### 3.0.0`, merge, then tag:

```
git tag v3.0.0
git push origin v3.0.0
```

The [release workflow](.github/workflows/release.yml) checks the tag against the manifest and the changelog, runs the tests, builds, and makes a GitHub release with both packages and that version's changelog as its notes. Then it submits the packages to the Chrome Web Store, Edge Add-ons and Firefox Add-ons, for each store that's set up, after your approval. A tag with a hyphen, like `v3.1.0-beta.1`, makes a pre-release and may keep the "(unreleased)" heading. Pre-releases never go to the stores. [Releasing](docs/releasing.md) covers setting up each store and what to do when a submission fails.

### Icons, fonts and sound

`tools/` has the scripts that generate the icons and the notification sound:

- The line icons and the logo (the @ of B@9 drawn as a clock at nine) were drawn for Back at 9 and are generated by `tools/make_icons.py`. To change them, edit that script, run it, then run `tools/render_logo.py` to update the PNG toolbar icons (needs Pillow and Chrome, Chromium or Edge).
- `tools/make_sound.py` generates the notification chime, `sounds/chime.mp3` (needs ffmpeg).

The fonts in `fonts/`, Instrument Sans and Martian Mono, are bundled under the SIL Open Font License; the licence files are next to them. They're loaded from the extension itself, never from a font service.

### Project layout

| Path | What it is |
|---|---|
| `manifest.json` | The extension manifest (Manifest V3) |
| `scripts/common.js` | Shared logic: storage, snooze times, bringing tabs back, helpers |
| `scripts/background.js` | Alarms, right-click menu, keyboard shortcuts, notifications |
| `scripts/service-worker.js` | Background entry point for Chrome and Edge |
| `html/popup.html`, `scripts/popup.js` | The toolbar popup |
| `scripts/rail.js` | The time rail used by the popup and Snoozed tabs |
| `html/nap-room.html`, `scripts/nap_room.js` | Snoozed tabs |
| `html/settings.html`, `scripts/settings.js` | Settings |
| `html/rise-and-shine.html`, `scripts/rise.js` | Back on time, the page shown when a window comes back |
| `_locales/` | The words, in English and any translations ([Translating](docs/translating.md)) |
| `fonts/` | Instrument Sans and Martian Mono, with their licences |
| `docs/` | [Features](docs/features.md), [changelog](docs/changelog.md), [privacy](docs/PRIVACY.md), [browser compatibility](docs/compatibility.md), [translating](docs/translating.md) |
| `store/` | Store listing text and images |
| `tools/tests/` | Unit tests (`unit/`), build tests and end-to-end tests in headless Chrome |
| `.github/workflows/`, `tools/release/` | CI, releases and store submission ([Releasing](docs/releasing.md)) |

See the [changelog](docs/changelog.md) for what's changed.

## Contributing and bug reports

Found a bug or have an idea? [Open an issue](https://github.com/sarilouis/back-at-9/issues). For bugs, please say which browser and version you use, what you did, what you expected and what happened instead. A screenshot and any errors from the extension's console help a lot (on your browser's extensions page, open Back at 9's service worker or background page to see them).

Pull requests are welcome. Please keep changes focused, add or update unit tests for logic you change, test them in Chrome or Edge and in Firefox, and describe what you changed and why. CI runs on every pull request.

## Colours

Blue ink on white, with one orange for "now". Ink: `#14228A` | Rail blue: `#3352F2` | Now: `#FF5B2E` | Paper: `#FFFFFF`

The dark theme uses ink `#E6EAFF`, rail `#7F95FF` and now `#FF7A4D` on `#0B0F26`. All colours are in `styles/common.css`.

## License

Back at 9 is licensed under the [GNU GPLv3](LICENSE).

It is a modified version of Snoozz, copyright Rohan Bhansali, also licensed under the GNU GPLv3. The commit history records every change made since the fork.
