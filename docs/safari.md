# Back at 9 on Safari

Back at 9 is released for Chrome, Microsoft Edge and Firefox. **It isn't released for Safari**, and the Safari build hasn't been tested since the move to Manifest V3. The code still has Safari branches from Snoozz, which Back at 9 is based on, so you can build it for your own Mac. Expect rough edges.

## Requirements

- A Mac with **Xcode** and its Command Line Tools
- **Safari 17** or later, with **Settings › Advanced › Show features for web developers** turned on, and **Develop › Allow Unsigned Extensions** chosen (Safari asks again after each restart)

## Build it

From the folder that holds `manifest.json`:

```
./safari.sh
```

The script does two things, which you can also run yourself:

1. [Convert the extension](https://developer.apple.com/documentation/safariservices/converting-a-web-extension-for-safari) into an Xcode project:
   ```
   xcrun safari-web-extension-converter . --app-name "Back at 9" --bundle-identifier com.sarilouis.backat9 --swift --macos-only --force --no-open
   ```
2. Build it:
   ```
   cd "Back at 9"
   xcodebuild -scheme "Back at 9" build
   ```

Then open the app once, and turn on Back at 9 in **Safari › Settings › Extensions**. If `safari.sh` says "Permission denied", run `chmod +x ./safari.sh` first.

## What's different in Safari

What the code does on purpose (from Snoozz, not tested since):

- **Only single tabs**: snoozing a window or a selection is turned off, because reading every tab's address makes Safari ask for permission on each site.
- **No keyboard shortcuts**: Safari doesn't let extensions have them. Settings says so in place of the shortcut table.
- **Tabs can come back late**: the popup, Snoozed tabs and Settings ask the background to check for tabs that are due whenever they open, because Safari may not wake the background on time.
- **No notifications**, if Safari doesn't offer the `notifications` API; tabs still come back.

Found something broken? [Report it](https://github.com/sarilouis/back-at-9/issues) and say it's Safari.
