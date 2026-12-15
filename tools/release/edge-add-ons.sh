#!/usr/bin/env bash
# Uploads a package to Microsoft Edge Add-ons and submits it for certification (Add-ons API v1.1).
# Edge takes the Chrome package.
#
#   tools/release/edge-add-ons.sh build/back-at-9-3.0.0-chrome.zip "Notes for the reviewers"
#
# Needs, in the environment:
#   EDGE_CLIENT_ID, EDGE_API_KEY   from Partner Center › Microsoft Edge › Publish API (the key expires; renew it there)
#   EDGE_PRODUCT_ID                from the extension's overview page in Partner Center
# EDGE_UPLOAD_ONLY=true uploads the package to the draft without submitting it.
# EDGE_API changes the endpoint, for testing.
set -euo pipefail

zip="${1:?usage: edge-add-ons.sh PACKAGE.zip [NOTES]}"
notes="${2:-}"
for v in EDGE_CLIENT_ID EDGE_API_KEY EDGE_PRODUCT_ID; do
	[ -n "${!v:-}" ] || { echo "::error::$v is not set"; exit 1; }
done
api="${EDGE_API:-https://api.addons.microsoftedge.microsoft.com}/v1/products/$EDGE_PRODUCT_ID/submissions"
auth=(-H "Authorization: ApiKey $EDGE_API_KEY" -H "X-ClientID: $EDGE_CLIENT_ID")
json() { python3 -c "import json, sys; d = json.load(sys.stdin); print(eval(sys.argv[1], {}, {'d': d}) or '')" "$1"; }

# Starts an operation and prints its id, from the Location header of the 202 answer. Its output is captured,
# so a failure is reported on fd 3, the job's log.
exec 3>&1
start() {
	local what="$1" headers body; shift
	body=$(mktemp)
	headers=$(curl -sS --fail-with-body -D - -o "$body" "${auth[@]}" "$@" 2>&1) || { { cat "$body"; echo; echo "$headers"; echo "::error::$what failed"; } >&3; rm -f "$body"; return 1; }
	rm -f "$body"
	echo "$headers" | tr -d '\r' | awk -F': ' 'tolower($1) == "location" { n = split($2, p, "/"); print p[n] }'
}
# Waits for an operation to finish; fails unless it succeeded. With patient, still in progress after the wait is fine.
wait_for() {
	local url="$1" what="$2" patient="${3:-}" answer status
	for _ in $(seq 1 60); do
		answer=$(curl -sS --fail-with-body "${auth[@]}" "$url" 2>&1) || { echo "$answer"; echo "::error::Checking the $what failed"; exit 1; }
		status=$(echo "$answer" | json "d.get('status')")
		echo "$what: $status"
		[ "$status" = InProgress ] || break
		sleep 10
	done
	if [ "$status" = InProgress ] && [ -n "$patient" ]; then
		echo "::notice::$what is still in progress at Edge; Partner Center shows how it goes"
		return
	fi
	if [ "$status" != Succeeded ]; then
		echo "$answer"
		echo "::error::$what didn't succeed ($status)"
		exit 1
	fi
}

echo "Uploading $zip"
op=$(start "The upload" -X POST -H "Content-Type: application/zip" -T "$zip" "$api/draft/package") || exit 1
[ -n "$op" ] || { echo "::error::Edge didn't return an operation id for the upload"; exit 1; }
wait_for "$api/draft/package/operations/$op" Upload

if [ "${EDGE_UPLOAD_ONLY:-}" = true ]; then
	echo "::notice::Uploaded to Edge Add-ons as a draft. Publish it in Partner Center."
	exit 0
fi
echo "Submitting for certification"
body=$(NOTES="$notes" python3 -c "import json, os; print(json.dumps({'notes': os.environ['NOTES']}))")
op=$(start "Submitting for certification" -X POST -H "Content-Type: application/json" -d "$body" "$api") || exit 1
[ -n "$op" ] || { echo "::error::Edge didn't return an operation id for the submission"; exit 1; }
wait_for "$api/operations/$op" Submission patient
echo "::notice::Submitted to Edge Add-ons for certification. It's published when certification passes."
