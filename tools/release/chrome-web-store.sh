#!/usr/bin/env bash
# Uploads a package to the Chrome Web Store and submits it for review (Chrome Web Store API v2).
# The store reviews it and publishes it when it passes, with the listing's current visibility.
#
#   tools/release/chrome-web-store.sh build/back-at-9-3.0.0-chrome.zip
#
# Needs, in the environment:
#   CWS_CLIENT_ID, CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN   OAuth credentials (see docs/releasing.md)
#   CWS_PUBLISHER_ID, CWS_EXTENSION_ID                   from the Developer Dashboard
# CWS_UPLOAD_ONLY=true uploads the package as a draft without submitting it.
# CWS_API and CWS_OAUTH_URL change the endpoints, for testing.
set -euo pipefail

zip="${1:?usage: chrome-web-store.sh PACKAGE.zip}"
for v in CWS_CLIENT_ID CWS_CLIENT_SECRET CWS_REFRESH_TOKEN CWS_PUBLISHER_ID CWS_EXTENSION_ID; do
	[ -n "${!v:-}" ] || { echo "::error::$v is not set"; exit 1; }
done
api="${CWS_API:-https://chromewebstore.googleapis.com}"
item="publishers/$CWS_PUBLISHER_ID/items/$CWS_EXTENSION_ID"
json() { python3 -c "import json, sys; d = json.load(sys.stdin); print(eval(sys.argv[1], {}, {'d': d}) or '')" "$1"; }
# A request; on failure, says which step failed and what the server answered (on fd 3, the job's log, as
# req's own output is captured), and stops
exec 3>&1
req() {
	local what="$1" out; shift
	out=$(curl -sS --fail-with-body "$@" 2>&1) || { echo "$out" >&3; echo "::error::$what failed" >&3; exit 1; }
	echo "$out"
}

echo "Getting an access token"
answer=$(req "Getting an access token" "${CWS_OAUTH_URL:-https://oauth2.googleapis.com/token}" \
	--data-urlencode "client_id=$CWS_CLIENT_ID" --data-urlencode "client_secret=$CWS_CLIENT_SECRET" \
	--data-urlencode "refresh_token=$CWS_REFRESH_TOKEN" --data-urlencode grant_type=refresh_token) || exit 1
token=$(echo "$answer" | json "d.get('access_token')")
[ -n "$token" ] || { echo "::error::Google didn't return an access token"; exit 1; }
echo "::add-mask::$token"
auth=(-H "Authorization: Bearer $token")

echo "Uploading $zip"
upload=$(req "The upload" "${auth[@]}" -X POST -T "$zip" "$api/upload/v2/$item:upload") || exit 1
echo "$upload"
state=$(echo "$upload" | json "d.get('uploadState')")
for _ in $(seq 1 30); do
	[ "$state" = IN_PROGRESS ] || break
	sleep 10
	answer=$(req "Checking the upload" "${auth[@]}" "$api/v2/$item:fetchStatus") || exit 1
	state=$(echo "$answer" | json "d.get('lastAsyncUploadState')")
	echo "Upload: $state"
done
if [ "$state" != SUCCEEDED ]; then
	echo "::error::The upload didn't succeed ($state). The Developer Dashboard says why; a version the store already has is the usual reason."
	exit 1
fi

if [ "${CWS_UPLOAD_ONLY:-}" = true ]; then
	echo "::notice::Uploaded to the Chrome Web Store as a draft. Submit it for review in the Developer Dashboard."
	exit 0
fi
echo "Submitting for review"
answer=$(req "Submitting for review" "${auth[@]}" -X POST "$api/v2/$item:publish") || exit 1
echo "$answer"
echo "::notice::Submitted to the Chrome Web Store for review. It's published when the review passes."
