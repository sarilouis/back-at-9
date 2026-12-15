# Privacy

Back at 9 doesn't collect or send any data about you or your tabs. There are no analytics, accounts or servers of Back at 9's own.

Your snoozed tabs and settings are saved in your browser's local extension storage. They leave your device only if you export them to a file yourself, or turn on Sync. If you turn on automatic backups, Back at 9 saves backup files to your Downloads folder; they stay on your computer.

## Sync

Sync is off unless you turn it on in Settings. When it's on, Back at 9 puts your waiting snoozed tabs (their addresses, titles and times) and your settings in your browser's sync storage, and your browser syncs them through your own browser account: your Google account in Chrome, your Microsoft account in Edge, your Mozilla account in Firefox. They're handled like the browser's other synced data, such as bookmarks, under that company's privacy policy. Back at 9's developer never receives them. A name for each device (for example "Chrome on Windows", which you can change) and when it was last used are synced too, so your devices can agree which one brings a tab back. Your history and tabs snoozed from private windows aren't synced. Turning sync off with "Turn off and remove" deletes the synced copy.

The fonts and icons are part of the extension. Back at 9's pages don't load anything from a font service or any other website, apart from the site icons below.

## Site icons

Back at 9 shows each website's icon next to its snoozed tabs, in the popup, on the Snoozed tabs page and on the page shown when a window comes back.

- **Chrome and Edge**: the icons come from the browser's own icon cache. Nothing leaves your device.
- **Firefox**: extensions can't read Firefox's icon cache, so Back at 9 loads the icons from Google's favicon service (`www.google.com/s2/favicons`). This sends Google the domain name of the site (for example `example.com`), not the full address of the page. Because of this, Back at 9's Firefox listing declares that it shares "browsing activity", and Firefox shows this when you install it. Nothing else is shared, and nothing is sent to Back at 9's developer.

## Permissions

- **tabs**: to read the address and title of the tabs you snooze, close them, and reopen them later
- **alarms**: to bring tabs back at the right time
- **storage**: to save your snoozed tabs and settings, and to sync them through your browser account if you turn on Sync
- **notifications**: to tell you when a tab is back
- **contextMenus**: for the right-click snooze options
- **idle**: to check for tabs that should have come back while your computer was asleep
- **favicon** (Chrome and Edge only): to show site icons from the browser's own icon cache
- **offscreen** (Chrome and Edge only): to play the notification sound, which the extension's background can't do itself
- **downloads** (optional, asked for only if you turn on automatic backups): to save backup files to your Downloads folder

## Differences from Snoozz

Snoozz sent the snooze option you chose (for example `monday.1615`) to a statistics server, and opened pages on its website when the extension was installed or removed. Back at 9 removes both.
