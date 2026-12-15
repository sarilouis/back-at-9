# Releasing

A release is a version tag. Pushing one runs the [release workflow](../.github/workflows/release.yml), which makes a GitHub release with the packages and then sends them to each browser store that's set up. Until a store is set up, its job is skipped, and nothing is sent anywhere.

## Making a release

1. Set the version in `manifest.json`. Each store refuses a version it already has.
2. In `docs/changelog.md`, change the heading `### 3.0.0 (unreleased)` to `### 3.0.0`. Merge.
3. Tag and push:

   ```
   git tag v3.0.0
   git push origin v3.0.0
   ```

The release job checks the tag against the manifest and the changelog, runs the tests, builds, and makes the GitHub release with that version's changelog as its notes. Then each store that's set up gets the package and submits it for review. Each store reviews every version, so a release reaches people when that store's review passes, which takes from minutes to a few days.

A tag with a hyphen, like `v3.1.0-beta.1`, makes a GitHub pre-release and is never sent to the stores.

To send a release that already exists, for example once a store is set up or after a submission failed: Actions › Release › **Run workflow**, with the tag and the store. **Upload as a draft** puts the package in the Chrome and Edge dashboards without submitting it, so you can submit it there yourself.

## What happens before a store job runs

- **Set up:** a store's job runs only when its repository variables below are set. Remove a variable to turn that store off.
- **Your approval:** the store jobs run in the `stores` environment. With a required reviewer on it (setup step 1), every release waits for you to click **Approve** in the run before anything is sent.
- **Drafts only:** with the repository variable `STORE_UPLOAD_ONLY` set to `true`, Chrome and Edge get the package as a draft and nothing is submitted for review. Firefox has no drafts, so it's skipped.

## Setting it up

Everything here is done once, by you: it needs your accounts, and the credentials must never be in the repository.

### 1. The `stores` environment (GitHub)

1. Repository **Settings › Environments › New environment**, name it `stores`.
2. Tick **Required reviewers** and add yourself, so each release waits for your approval. Under **Deployment branches and tags**, choose **Selected branches and tags** and add the tag rule `v*` and the branch `main`.
3. The secrets below go in this environment (**Environment secrets**). The variables go in **Settings › Secrets and variables › Actions › Variables**, as repository variables, because the workflow reads them to decide whether a store job runs at all.

### 2. Chrome Web Store

**First version, by hand.** The API can only update an item that exists:

1. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), turn on 2-step verification for the Google account if it isn't on yet. The store requires it.
2. Add a new item with `back-at-9-<version>-chrome.zip` from a GitHub release (or `python build.py`). Fill in the Store listing and Privacy tabs from [store/listing.md](../store/listing.md), and submit it.
3. Note the **item ID** (32 letters, on the item's Package tab) and your **publisher ID** (Publisher › Settings).

**API access** ([Google's guide](https://developer.chrome.com/docs/webstore/using-api)):

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the **Chrome Web Store API**.
2. Configure the OAuth consent screen: External, with your app name and email, and add your own Google account as a test user.
3. Under Credentials, create an **OAuth client ID** of type *Web application*, with `https://developers.google.com/oauthplayground` as an authorized redirect URI. Note the client ID and client secret.
4. In the [OAuth Playground](https://developers.google.com/oauthplayground), open the settings, tick **Use your own OAuth credentials** and enter them. Authorize the scope `https://www.googleapis.com/auth/chromewebstore`, signed in as the account that owns the item. Then **Exchange authorization code for tokens** and note the **refresh token**.
5. On the consent screen, **Publish app** (to "In production"). Google expires refresh tokens after 7 days while an app is in "Testing", and the store jobs would then fail until you made a new one.

| Where | Name | Value |
|---|---|---|
| Environment secret | `CWS_CLIENT_ID` | OAuth client ID |
| Environment secret | `CWS_CLIENT_SECRET` | OAuth client secret |
| Environment secret | `CWS_REFRESH_TOKEN` | Refresh token |
| Repository variable | `CWS_PUBLISHER_ID` | Publisher ID |
| Repository variable | `CWS_EXTENSION_ID` | Item ID. Setting this turns the Chrome job on. |

### 3. Microsoft Edge Add-ons

**First version, by hand.** The API can only update a product that exists:

1. Register in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) for the Microsoft Edge program (free).
2. Create a new extension with the same Chrome zip. Fill in its listing from [store/listing.md](../store/listing.md), and submit it.
3. Note the **product ID**: the GUID on the extension's overview page, also in its address.

**API access** ([Microsoft's guide](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)): in Partner Center, Microsoft Edge › **Publish API**, enable the new experience, then **Create API credentials**. Note the **client ID** and the **API key**. The key has an expiry date shown on that page: make a new one there before it expires, and replace the secret.

| Where | Name | Value |
|---|---|---|
| Environment secret | `EDGE_CLIENT_ID` | Client ID |
| Environment secret | `EDGE_API_KEY` | API key |
| Repository variable | `EDGE_PRODUCT_ID` | Product ID. Setting this turns the Edge job on. |

### 4. Firefox Add-ons (addons.mozilla.org)

**First version, by hand.** The workflow only adds versions to a listing. It never creates one.

1. [Submit a new add-on](https://addons.mozilla.org/developers/addon/submit/distribution) with `back-at-9-<version>-firefox.zip`, choosing **On this site**. Use the listing and the source-code note in [store/listing.md](../store/listing.md). The add-on's ID comes from the manifest (`backat9@sarilouis`).
2. Under **Tools › Manage API Keys** ([direct link](https://addons.mozilla.org/developers/addon/api/key/)), generate credentials. Note the **JWT issuer** and the **JWT secret**.

| Where | Name | Value |
|---|---|---|
| Environment secret | `AMO_JWT_ISSUER` | JWT issuer |
| Environment secret | `AMO_JWT_SECRET` | JWT secret |
| Repository variable | `AMO_SUBMIT` | `true`. This turns the Firefox job on. |

Each version is submitted with a note to the reviewers saying the code isn't minified, linking to the tag, and naming the third-party libraries in `scripts/`.

## When a store job fails

The job's log has the store's own error message. The usual causes:

- **The store already has this version.** Raise the version in `manifest.json`.
- **A version is still in review.** Edge and Firefox don't take a new one until it's done. Wait for the review to finish, then **Run workflow** for that store.
- **The credentials expired.** This means the Edge API key, or a Chrome refresh token made while the consent screen was in Testing. Make new ones and replace the secrets, then **Run workflow** for that store.

A failed store job doesn't affect the GitHub release or the other stores.
