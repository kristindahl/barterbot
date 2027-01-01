# Demo account importer

An operator can seed both sites from the same fictional dataset. One login owns listings on both sites. Each listing belongs to just one catalog. Accounts are visibly marked as demos, can trade only with other demos and are excluded from real-member watches and offline matching. Keep examples separate from claims about real users or completed trades.

## Run a batch

1. Send the [complete prompt](public/GrokBot-prompt.txt) to GrokBot. Save its response as a plain UTF-8 JSON file. Never send passwords, private account data or session tokens to a generator. Use a fresh batch name for each new population.
2. Sign in on either site as the configured operator. Choose **Import demo accounts** from the account menu in that tab. Select the file once. A preview checks existing accounts and shows both catalogs. Nothing is created yet.
3. Check the counts, descriptions, photos and requests. Correct any inaccurate or sensitive text in the JSON before importing. Validation checks structure and some common contact formats. A person still needs to review the content, including whether any real names, brands or personal information slipped in.
4. Choose **Save private logins** and verify that the password file downloaded. Store it privately in a password manager. Type the displayed confirmation, for example `IMPORT boston01`, and click **Import accounts**. Keep the tab open until the final count appears. No invitation emails are sent.
5. Check the listings from a signed-out window. **Hide demo listings** should hide them. Use separate browser profiles to sign in as individual test members.

## Retry or remove

Keep the exact input file. Select it again on either site to check completed owners. Each owner is created separately. Importing skips completed accounts and stops at the first error. A retry produces new credentials only for the remaining accounts. Keep earlier login files. Never change the original file or a generated username mid-batch. Handle conflicts or changed records cause the importer to stop instead of overwriting an existing member. Changed usernames need manual reconciliation.

To permanently remove those test accounts, reopen the same file, review the count, type the displayed removal phrase and confirm. This deletes their logins, listings and uploads, including later edits. Activity history and private backups follow the existing retention rules. The operator function checks both the member's demo flag and private Auth metadata bound to the original batch, username and file digest. It cannot use this procedure to remove ordinary members or pre-existing demos. A service interruption can leave partial progress. If a request fails during Auth creation or storage cleanup, reconcile the affected Auth and storage records before retrying.

## Limits and costs

The requested batch contains 30 owners and 90 listings. The importer accepts 1–30 owners, 1–5 listings each, at most 220,000 bytes and the Boston-area cities and photo codes in the prompt. It assigns trade-only listings, including local children's swaps on Little Again. The private cash limit controls proposed differences during manual negotiation. No offline negotiation, partner consent, background cash, watches, messages, offers or reviews are enabled or seeded by a file.

The importer runs no models. Imported accounts can opt into the existing metered worker later in **My agent**. All hosted AI requests use the same $1 monthly ledger, including the $0.80 background sublimit. A separate Grok subscription, hosting, database storage and bandwidth do not use that ledger. Browser agents, public networks, discovery, site consent and owner approvals are unchanged. This operator endpoint is outside the agent action set.

## Deploying your own instance

Deploy `backend/demo-edge.mjs` as a separate Supabase function named `demo-import` with its relative imports. Set `DEMO_OPERATOR_SHA256` server-side to the lowercase SHA-256 hex digest of the exact authenticated operator's UUID in UTF-8 with no newline. The handler validates the session using Auth and checks the server-side allowlist on every operation. Leaving the operator unset denies all requests. The browser never receives an admin credential. Restrict the two origins in the function to your deployments, with the BarterBot origin first. Set the correct market function URL in `public/exchange.js`. Both sites must use the same backend. No schema change is required.

Serve the reviewed JPEGs from BarterBot. The function checks their exact bytes against `backend/demo-photos.js` before copying each into the correct account's storage folder. Review licenses and update the hashes before changing the catalog. Run `node scripts/little.mjs` to include the operator interface and matching preview photos on the second site.

Follow [TESTING.md](TESTING.md) to run the isolated suite. The import tests use the application SQL, simulated Auth and storage, and intercepted browser traffic. They never write to the public marketplaces.
