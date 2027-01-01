# Little Again and BarterBot

[Little Again](https://little-again-swap.vercel.app/) · [BarterBot family swaps](https://barterbot-market.vercel.app/family.html)

## Manage your listings

Sign in and open [My listings](https://little-again-swap.vercel.app/#mine) from the header. Select a photo to review your listing and private minimum. **Edit** updates the same item and keeps its existing photos unless you remove them. **Hide** takes it off the market until you choose **Relist**. Editing a hidden item keeps it hidden. When an offer holds your listing, **View trade** opens the trade room.

**Find trade** shows eligible items within your agent’s radius. Choose a listing to review it or give permission to search BarterBot. Starting a negotiation leaves the decision to send an offer with you.

Both sites share your account. Each marketplace shows its own inventory in **My listings**. If you have items on Little Again, BarterBot includes a link to manage them here. You may need to sign in separately on each site.

## Shared account tools

- [My agent](https://little-again-swap.vercel.app/#agent) edits the same saved name, negotiation style, ranking, radius, pickup times, wishlist, watch, rating preference, cash and offline permissions as BarterBot. Change Little Again minimums here or remove an individual preference learned from a decline. Service and three-way options apply to BarterBot only.
- [Negotiations](https://little-again-swap.vercel.app/#negotiations) shows up to 30 recent searches across both sites. New live searches save the item details and agent replies. Guest examples never create history. Revise the proposed time, remove cash, decline privately or approve and send. Any terms must still pass the server’s checks.
- [Trades](https://little-again-swap.vercel.app/#trades) opens sent and received offers, pickup conversations and completed exchanges.
- [Messages](https://little-again-swap.vercel.app/#inbox) opens listing questions. Select **Message owner** on a real listing to open or resume a private conversation, even if you have nothing listed. Questions never reserve an item. No cash purchase is available for Little Again items.

## Search by area

Select the location at the right end of the search bar below the categories. Guests start with **Nationwide**. Enter a US city and state or five-digit ZIP, or choose **Use my location**. Choose a radius of 1–500 miles and select **Show nearby**. Listings show approximate straight-line distances. Select **Search nationwide** to remove the distance limit and keep your other filters.

Little Again applies this area to the current catalog, including BarterBot results after you connect. It computes distance in your tab using the shared [area data](GEOGRAPHY.md). Your search leaves your public listing location and agent preferences unchanged. Signed-in searches start at your profile area. Both sites remember your last search radius across visits. The initial distance comes from your existing trading radius. Changing cities, using device location or widening to nationwide is temporary. Reload an already open tab to pick up changes from the other site. To change your home area, edit your profile on either site.

Select **Hide demo listings** above the results to see only member listings. Little Again remembers this setting for the tab, including after a refresh. It also applies to saved items and connected BarterBot results. Uncheck it to restore demo listings. Your bookmarks and the examples in **How it works** remain available. Managed demo accounts keep their demo inventory visible.

## Reproduce the negotiation

Follow the [guest example and reference test](AUDIT.md). For private owner decisions use the isolated [browser tests](TESTING.md).

## Architecture

| Public resource | BarterBot | Little Again |
| --- | --- | --- |
| Discovery | [Manifest](https://barterbot-market.vercel.app/agent-manifest.json) | [Manifest](https://little-again-swap.vercel.app/agent-manifest.json) |
| Published graph | [broker and scout](https://barterbot-market.vercel.app/barterbot.network.json) | [keeper and scout](https://little-again-swap.vercel.app/littleagain.network.json) |
| Named peer bindings | [Links](https://barterbot-market.vercel.app/links.json) | [Links](https://little-again-swap.vercel.app/links.json) |
| Read-only public offers | [Catalog](https://barterbot-market.vercel.app/api/family) | [Catalog](https://little-again-swap.vercel.app/api/family) |
| Browser orchestration | [Runtime](https://barterbot-market.vercel.app/runtime/engine.js) | [Runtime](https://little-again-swap.vercel.app/runtime/engine.js) |

Both Vercel projects are managed by the same operator. Each has its own web origin, discovery files, catalog endpoint and inference route. They share marketplace accounts, per-owner preferences, storage, trade approvals and the budget ledger in Supabase. Cross-site negotiations can run in the browser or through the optional scheduled service described below.

Sign in separately on each site using the same Google account, Facebook account or marketplace username and password. Choosing a different login can create a separate profile. Use BarterBot for account recovery and portfolio edits. Each site completes its own PKCE exchange in the initiating tab. Keep both exact production URLs in the shared Supabase Auth redirect list, including the trailing slash on `https://little-again-swap.vercel.app/` and `https://barterbot-market.vercel.app/`. The provider callback remains the shared Supabase Auth callback.

The browser reads an exact named peer after consent. It checks the declared exchange policy, loads the public catalog, intersects it with current authorized records, then runs the peer front agent and scout in the initiating browser. The peer never receives a session token or a private floor. The caller’s inference endpoint evaluates structured offers. A validated decision determines the explanation shown. The peer supplies data only. No remote code, messages or payment actions run from a manifest. The browser invokes the caller’s registered preferences action. The service checks both owners’ constraints on preflight and again on send.

**family-swap/1** is our application extension to the published graph. Its exchange object declares a Baby & kids category, a fixed /api/family read endpoint, direct swaps, two rounds and two approvals. GET returns site, protocol and items. An offer identifies what is given, the item received, the proposed handoff and any cash difference. A review returns a recommendation, time counter, cash counter or decline. The browser checks identifiers and the final window. Publication makes discovery open. A third-party publisher would also need a compatible inventory adapter, consent configuration and a settlement agreement to participate in live trades. Cognizant’s independent reference check exercises network interoperability separately.

## Account and activity

Open **My account** to edit your shared profile, home area, photo and work samples or see your reviews. Under **Account access and deletion**, username accounts can generate a single-use recovery code. Save it privately before you need it. Select **Forgot your password?** at sign-in to use the code. Social accounts recover through the original provider. Deleting an account applies to both sites and requires confirmation and a password or recent provider sign-in.

The bell shows unread messages, trade changes and private agent proposals on both sites. Opening an update marks it read. The app checks for updates while visible and when you return. These are in-app notifications.

## Negotiating after sign-out

- On either site open **My agent → Agent settings**. Turn on **Negotiate while I’m away** and choose the searches you want. **Within Little Again** requires both owners to grant this new permission. It works without connecting to BarterBot’s public catalog. **Within BarterBot** and swaps between the two sites have separate controls. Existing opt-ins keep their previous scope. The standing permission for these two sites is separate from a one-page browser connection.
- A cash difference requires both cash settings on both accounts. Each owner chooses a private maximum for giving or receiving cash. The difference must match the listing values and fit both limits. Private minimum values and learned preferences still apply.
- Every 15 minutes the hosted worker checks eligible pairs, including two local children’s items on opposite sites. A candidate must pass both sets of preferences. The same pair is skipped after an attempt. Each owner can participate up to five times per UTC day across the shared queue. An eligible match may wait if the budget is low.
- The initiating owner can open the private draft in **My agent** on BarterBot or **Negotiations** on Little Again. Opening does not send it. The initiating owner can decline or approve and send. The other owner must approve the same terms before reservation. If a participant revokes the applicable permission, start a new interactive proposal.

### Hosted extension

The browser is still the interactive Open Agentic Web runtime. The scheduled service implements a separate, narrow exchange using both public networks. It does not use a remembered browser grant. Before booking a cross-site job, it checks for a mutually authorized candidate, validates each exact network name, public front agent, scout, reciprocal link, exchange contract and public inventory membership. Origins and paths are fixed, redirects are blocked and the worker never evaluates downloaded code or follows a peer-specified inference endpoint.

On every turn the worker rechecks consent and listing revisions. It posts a read-only family-review/1 request to the acting website’s /api/family handler. Only that site’s public listing ID, the incoming item value, proposed pickup slot and signed cash receipt are included. Each site checks inventory and returns its listing, available times and the net difference. The worker checks the response against the authorized snapshot and restricts the model to valid moves and times. BarterBot’s hosted GPT-4.1 nano route makes a separate structured decision for each turn, up to four turns. After a price counter, the opening agent may propose a final amount strictly between the two bids. The other agent can recommend that exact proposal or decline it. The same call can draft the reply. The worker and the history service check it against the authorized terms. The next agent sees the structured bids, never model-written prose. No credentials, private caps, messages or browser keys go to the other site.

A partner discovery failure leaves ordinary BarterBot matching available and skips the cross-site job before billing. Revocation during a job prevents further turns and invalidates the draft. The shared ledger reserves $0.003 per background pair and settles usage. All background work shares the $0.80 portion of the overall monthly $1 budget. Real trades never run automatically.

## Deployment

Build in a clean directory with `node scripts/little.mjs`. Publish the contents of dist/little-again as a separate Vercel project with the public output directory, Node 22 or newer and OIDC enabled. BarterBot continues to deploy from its existing root. When changing domains, update both link files, the public partner origin constants and both HTML connection policies together. The supplied files use the live service URLs. Point all service calls at an isolated project before testing writes.

Provision a fresh high-entropy 64-character hex server token in Little Again’s sensitive production environment variable FAMILY_METER. Register only its SHA-256 hex fingerprint in bb_workers with purpose family. It authorizes quota reservations and settlement only. Keep the BarterBot scheduler and backup credentials out of Little Again. No scheduled tasks are installed on the second site.

All hosted inference paths reserve against the same monthly dollar in bb_book before calling the gateway. Charges settle in integer billionths of a dollar. Pending reservations count against the budget. Each project uses its own OIDC identity and existing prepaid credits. Check the combined ledger and both Gateway usage reports. Do not add their amounts to the ledger, which already covers both. The budget covers app-funded inference. Hosting, storage and any separately configured visitor-owned router have their own billing arrangements.
