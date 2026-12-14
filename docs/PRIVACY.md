# Privacy

Pillowtab doesn't collect or send any data about you or your tabs. There are no analytics, accounts or servers.

Your snoozed tabs and settings are saved in your browser's local extension storage. They leave your device only if you export them to a file yourself.

## Site icons

To show a website's icon next to each snoozed tab, Pillowtab loads it from Google's favicon service (`www.google.com/s2/favicons`). This sends Google the domain name of the site (for example `example.com`), not the full address of the page.

## Permissions

- **tabs**: to read the address and title of the tabs you snooze, close them, and reopen them later
- **alarms**: to wake tabs up at the right time
- **storage**: to save your snoozed tabs and settings
- **notifications**: to tell you when a tab wakes up
- **contextMenus**: for the right-click snooze options
- **idle**: to check for tabs that should have woken while your computer was asleep

## Differences from Snoozz

Snoozz sent the snooze option you chose (for example `monday.1615`) to a statistics server, and opened pages on its website when the extension was installed or removed. Pillowtab removes both.
