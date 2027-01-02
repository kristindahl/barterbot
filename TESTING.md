# BarterBot tests

Use Node 24 or newer. From the project root run the following commands.

```sh
cd tests/e2e
npm ci --ignore-scripts
npm run installBrowser
npm test
```

If Google Chrome is already installed, skip the browser download and use `BB_CHROME=1 npm test` on macOS or Linux. To include Cognizant’s public reference network, add `-- --reference` after `npm test`. That optional test requires internet access and reads public JSON with no sign-in or inference. A failing assertion or unavailable reference causes a nonzero exit.

The public reference check in `tests/reference.mjs` rejects the first prompt before contact, approves the next run for exactly three pinned JSON files and checks that a subsequent run asks again. It rejects a changed path, origin or query and checks the helper call and zero model events.

## Signed-out negotiation scorecard

Run `node scripts/scorecard.mjs /private/run/results.json > /private/report.html` locally. Supply additional results paths in chronological order to compare batches. Keep live data and reports outside the repository. No model or site is contacted. Use sanitized demo runs with pre and post ledger snapshots, session counts, active real owner counts, rooms and pending counts. Include each job’s two owner aliases, items, voices, saved moves, status, cash, sessions, settled nano-dollar cost and timestamp. Count the source of the decision separately from the saved wording. Missing evidence or a batch guard failure warrants investigation. A nonzero exit can also mean incomplete route coverage.

Optionally put `ratings.json` next to each input. Use an array of objects with `started`, `items` (the two titles in order), `ratings` and `note`. Review each exchange for natural conversation, financial judgment, voice consistency, compliance with both owners’ private limits, accurate reasoning and whether fallback wording was necessary, in that order. Use Pass, Flag, N/A or Unverified. Check each bid from the initiating owner’s perspective against both floors, permissions, payment ceilings and learned restrictions in the authorized test fixture. Record only the assessment. Never include private limits or raw profiles. Missing draft evidence cannot establish that a fallback was necessary. Model-written text can still contain invented facts.

## What runs

| Test files | What they exercise |
| --- | --- |
| e2e/partner.mjs | Three isolated signed-out scenarios including a Little Again swap with no partner traffic and a full-budget check with both sites’ actual read handlers, simulated model decisions, denied or missing consent, outage before billing, duplicate prevention, mid-turn revocation, review in both interfaces and a reservation check after withdrawal of permission. |
| e2e/wishlist.mjs | Shared wishlist, notifications and selective read receipts, acceptable alternatives, minimum condition, size, suggested listings and no paid requests. Uses its own local database. |
| e2e/member.mjs | Shared profile changes, recovery, deletion, cross-device bookmarks, notification links, Little Again agent preferences, private minimums, two-way messaging with a BarterBot member, question-only rooms, quick setup with site-specific consent, shared history with repeat checks and outcome filters, private declines and undoing learned preferences. Uses a separate local database. |
| e2e/family.mjs | Checks for separate catalogs and public data, consent and exact-name rejection, a cross-site counter, two owners approving in separate browsers and both confirming receipt, plus phone registration, search, filters, saved listings through reload, listing upload and local negotiation. All traffic is intercepted. |
| e2e/ui.mjs | Thirteen browser scenarios. Registration, Google, Facebook, X, profile consent, listings and services, mobile layout, filtering, location, messages, alerts, proposals, cash, holds, handoff, reviews, managed demos, recovery, deletion, policies and support. |
| e2e/cash.mjs | Six signed-out scenarios. Private minimums, filtering before billing, private learned preferences, undo, one-time decisions, two metered demo copies, repeat-run prevention and unchanged inventory. Full and halfway cash counters, rejection of altered amounts, private phone revision and decline, stale approval prevention, revocation, cap changes, second approval and release. |
| e2e/flows.mjs | Five scenarios through the market handler, database and worker. Includes both owners signed out, a repeat worker run, the initiating owner returning to a private proposal in a phone browser, human decisions, three-way swaps, review visibility, expiration, stale writes and cleanup. |
| agent.mjs, market.mjs | Browser network behavior, agent controls, privacy boundaries, geography, social profiles, rooms, abuse reports and trade rules. |
| durable.mjs, gateway.mjs, meter.mjs | Matching fairness, backup integrity and recovery, provider responses, quota, metering and budget cutoffs. |
| reference.mjs | Optional independent network fetch and local execution using the published graph. |

## Mobile and member safety checks

Run the normal suite with Chrome. `tests/e2e/trust.mjs` checks horizontal overflow at 320, 390 and 768 CSS pixels, including the open dialog. It exercises Little Again sign-in, agent settings, listing details, a private report and a block, then unblocks on BarterBot and blocks again in a room. Both sites exercise photo selection and private rooms. The API cases cover reciprocal visibility, public catalog access, blocked approvals, withdrawal, retained history, attempts to bypass a block through profile edits, and scheduled matching.

`tests/e2e/family.mjs` chooses voices, inspects the conversation and connection evidence at phone width and retries the Sunday counteroffer. `tests/agent.mjs` checks guest execution with a custom provider configured. Set `BB_SNAPSHOTS` to an existing directory to keep the layout captures. These are desktop Chrome viewport checks. Physical phones, virtual keyboards, VoiceOver and TalkBack still need hands-on testing.

## Isolation and limits

Browser traffic goes through Playwright routing. The app loads from local files under a temporary origin. Browser contexts use a dead proxy as a fallback and block service workers. The local adapter runs the market handler against disposable PostgreSQL in PGlite. It loads the application SQL from all eight migrations, omitting hosted bucket provisioning and scheduling. The tests simulate Supabase Auth, OAuth providers, file storage, inference, billing and scheduled triggers. They do not need production keys. Do not point a manually served copy of the site at this suite. The normal client configuration uses production services.

To run just the browser scenarios after installing dependencies, run `node --test ui.mjs` here. To save About and mobile agent previews, set `BB_SNAPSHOTS` to an existing absolute directory. For a failed UI interaction check the recent actions and on-screen feedback in the test output.

A passing run does not verify third-party approval, uptime, live model quality or payment processing. Cash exchanges happen in person. The automated suite uses no paid model requests. Keep live account passwords, recovery codes and session information outside this folder.

For signed-out changes, include the independent network check with `node tests/e2e/run.mjs --reference`. The public reference check reads network files without authentication or a model call. The browser tests check the shared notification text, which party pays cash, counteroffers, permission changes and navigation width. See [the audit](AUDIT.md) for the separate metered production exercise. Ordinary regression tests never dispatch the production worker.

### Signed-out conversation checks

The protected hosted worker accepts the named exercise `dialogue`. Only the operator can run it. It uses fixed fictional inventory and the production decision path. It does not select member accounts or contact trading partners. It returns the decisions and displayed text without creating histories or offers. In exercise results a retained `line` contains the checked model wording. On new saved history turns, `wording` is `generated`, `standard` or `summary`. A generated rejection with `rewritten: true` came from the dedicated writing request. A summary is a factual status after no usable rejection was available. The separate `source` field describes the decision. Standard wording can accompany an AI decision. An enforced mismatch can have `source: rules` and `wording: generated` when the model explains the enforced decision. The worker applies the shared fit check without a semantic substitute lookup for these fixed cases.

The three cases cover equal-value clothing, a desk and espresso machine with different pickup windows, and a nursery cart offered to someone seeking alphabet blocks. The input fixtures restrict available times. The model can walk away. Inspect the actual actions, speaker perspective, and reasons. Treat a fallback as distinct from a generated message in any report.

Each invocation uses three ordinary background reservations against the monthly spending ledger. The maximum hold is $0.009 per suite. The diagnostic has a separate ceiling of three suites per UTC day. The scheduled worker never requests it. The regular automated suite uses simulated responses and tests the cap without incurring model charges.


## Listing questions

After installing the test dependencies, run `node tests/e2e/clarification.mjs` from the repository root. The 12 replays use recorded model responses and assert the prompt and schema digests before each response. Each pair signs out, waits for a question, then one account signs in to answer and signs out before resumption. The harness checks the absence of model spend while waiting, each marketplace scope, both sites’ summaries, separate message and reply fields, private history, duplicate prevention and the lack of trade rooms. No credentials or paid calls are needed. The partner tests exercise the two mobile reply screens, consent, expiration, changes, stale replies, cancellation and the single follow-up.
