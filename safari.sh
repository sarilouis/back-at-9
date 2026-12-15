#!/bin/bash
# Build Back at 9 for Safari on your own Mac. See docs/safari.md: the Safari build isn't released or tested.

set -e

# https://developer.apple.com/documentation/safariservices/converting-a-web-extension-for-safari
xcrun safari-web-extension-converter . --app-name "Back at 9" --bundle-identifier com.sarilouis.backat9 --swift --macos-only --force --no-open

cd "Back at 9"

# https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension
xcodebuild -scheme "Back at 9" build

echo "Built Back at 9 for Safari."
echo "Next steps:"
echo "1. In Safari, turn on Settings > Advanced > Show features for web developers"
echo "2. In the Develop menu, choose Allow Unsigned Extensions"
echo "3. In Safari > Settings > Extensions, turn on Back at 9"
