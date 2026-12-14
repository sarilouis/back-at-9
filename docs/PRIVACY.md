# Privacy

Pillowtab doesn't collect or send any data about you or your tabs. There are no analytics, accounts or servers.

Your snoozed tabs and settings are saved in your browser's local extension storage. They leave your device only if you export them to a file yourself. If you turn on automatic backups, Pillowtab saves backup files to your Downloads folder; they stay on your computer.

## Site icons

Pillowtab shows each website's icon next to its snoozed tabs.

- **Chrome and Edge**: the icons come from the browser's own icon cache. Nothing leaves your device.
- **Firefox**: extensions can't read Firefox's icon cache, so Pillowtab loads the icons from Google's favicon service (`www.google.com/s2/favicons`). This sends Google the domain name of the site (for example `example.com`), not the full address of the page. Because of this, Pillowtab's Firefox listing declares that it shares "browsing activity", and Firefox shows this when you install it. Nothing else is shared, and nothing is sent to Pillowtab's developer.

## Permissions

- **tabs**: to read the address and title of the tabs you snooze, close them, and reopen them later
- **alarms**: to wake tabs up at the right time
- **storage**: to save your snoozed tabs and settings
- **notifications**: to tell you when a tab wakes up
- **contextMenus**: for the right-click snooze options
- **idle**: to check for tabs that should have woken while your computer was asleep
- **favicon** (Chrome and Edge only): to show site icons from the browser's own icon cache
- **offscreen** (Chrome and Edge only): to play the notification sound, which the extension's background can't do itself
- **downloads** (optional, asked for only if you turn on automatic backups): to save backup files to your Downloads folder

## Differences from Snoozz

Snoozz sent the snooze option you chose (for example `monday.1615`) to a statistics server, and opened pages on its website when the extension was installed or removed. Pillowtab removes both.
