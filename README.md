# BarterBot and Little Again

Trade an item or skill through BarterBot, or swap children’s items on Little Again. Each marketplace publishes an agent network. Your browser can run agents from both sites with permission. A separate opt-in hosted worker looks for matches after sign-out. Owners approve the terms and confirm receipt.

**License** · [Apache 2.0](LICENSE) for original software, copyright 2026 Kristin Dahl. See [NOTICE](NOTICE), [third-party terms and exclusions](THIRD_PARTY.md) and [demo image credits](PHOTOS.md). Brand artwork and member uploads are separate.

**Start here** · [Little Again](https://little-again-swap.vercel.app/) · [Runtime and interoperability evidence](AUDIT.md) · [Isolated tests](TESTING.md)

[Open BarterBot](https://barterbot-market.vercel.app/) · [How it works](https://barterbot-market.vercel.app/#how) · [Public agent manifest](https://barterbot-market.vercel.app/agent-manifest.json) · [Photo credits](PHOTOS.md)

Read the [browser and integration test guide](TESTING.md) and [operator notes](OPERATIONS.md).

## Try it without an account

[See the clothes-for-blocks swap](https://barterbot-market.vercel.app/family.html?trace=1#how-alphabet) or [see the other side](https://little-again-swap.vercel.app/?trace=1#how-alphabet). Select **Connect & run example**, then **Agent activity**. These links enable the optional trace. No payment, sign-in, inference or offer is needed. The [audit](AUDIT.md) distinguishes the browser example, the separate reference network, owner approvals and the hosted search replay.

For a counteroffer, start on [BarterBot](https://barterbot-market.vercel.app/family.html#how-cotton) or [Little Again](https://little-again-swap.vercel.app/#how-cotton). Pick Friendly, Direct or Collaborative. Choose **Connect & run example** to let the two sites check a swap in your browser. Open the conversation to see why a Saturday-only owner passes on Sunday. Try again with Sunday available and compare the result. The voice affects phrasing. The owner’s instructions determine whether a pickup works.

**How the sites connected** shows what actually ran. **Read a recorded AI negotiation** is a separate transcript from a signed-out test with fictional listings. The opening uses standard wording and the two replies came from the model. Neither the transcript nor the interactive examples require paid inference, even with a custom provider selected.

## Member safety and information sharing

- Report a listing or a room to the operator. To stop contact, block the member separately. Manage blocks under **Account → Blocked members** on either site.
- A block works both ways while signed in. It hides each member’s listings from the other, filters scheduled matches and stops new messages, offers and approvals between them. A room involving both is restricted for all participants. Existing records remain available for reporting and managing previous trades. Withdraw pending offers separately. Guests and public agent catalogs can still see public listings.
- The listing form and server check new and changed listing text for common US phone numbers and email addresses. Duplicate and payment warnings are prompts to check the listing, not proof of fraud. Photos, unusual contact formats and addresses can still reveal private details. Keep contact details out of public fields and use Messages to pick a staffed meeting place.
- Public agents read public listing details. Hosts serving public files can see connection metadata. The scheduled cross-site check sends a public listing ID, the offered value, proposed time and cash adjustment to the relevant site. Agent prompts can include public item text, style, availability and negotiation turns. A dedicated clarification answer can supply a checked detail. Login credentials, room transcripts, block lists and private value limits are excluded. See [privacy details](public/privacy.html) for the separate opt-ins.

## Test a checkout

Use Node 24 or newer. Tests run in a local database with intercepted browser traffic. They use simulated model replies or recorded decisions. No live marketplace credentials are included.

```sh
cd tests/e2e
npm ci --ignore-scripts
npm run installBrowser
npm test
```

## Configure your own instance

The public checkout intentionally replaces production Supabase connection settings. Search for `project-ref.invalid` throughout the browser, CSP and API files. Replace it with your own Supabase hostname. Update the escaped hostname check in `public/review.js` as well. Set `YOUR_SUPABASE_PUBLISHABLE_KEY` in `public/social.js` to a publishable key only. Never ship server credentials to a browser.

Configure both marketplace origins, partner links, consent rules and OAuth redirects for your deployment. See the [second site build](LITTLE-AGAIN.md#deployment), the [storage and scheduler setup](DURABILITY.md) and the migration sequence below. Do not connect a fork to the demo's production accounts. Public examples above use the original live sites.

## Trade across sites

Open [Little Again](https://little-again-swap.vercel.app/) or [BarterBot family swaps](https://barterbot-market.vercel.app/family.html). Follow the [two-site walkthrough and deployment guide](LITTLE-AGAIN.md) for the two catalogs, shared approvals and common AI budget.

For signed-out matching, both owners enable offline searches and choose the same scope in **My agent → Agent settings**. Choose **Within Little Again** for two items there, **Within BarterBot** for two items here, or enable the separate cross-site option. The hosted worker checks each website separately. The initiating owner can open the private draft on either site. Cash differences require separate authorization.

## Ask about missing details

In **My agent → Agent settings → While you’re away**, choose which marketplaces to search. In **Listing questions**, enable asking, receiving or both. Both switches start off. The requesting agent needs permission to ask and the other owner must allow agent questions. Both need the applicable scheduled search permission. An agent may ask about a missing size, measurement, connector or model, condition or age range in an otherwise promising pair.

Open **Messages** and use **Answer for the agent** to respond, or decline. Ordinary chat stays separate. A vague answer gets one follow-up. The question expires after 72 hours. The requester can check progress in **Negotiations**. A clear response lets the next eligible scheduled search resume, subject to consent, availability and budget. Only people can send and approve offers.

## Try a trade

Sign in with an enabled social provider or create a username and password. Save a password login in a password manager. For username accounts, generate a one-time recovery code in Account access and store it securely. Social sign-in uses the original provider for recovery. The session is held in the current tab. Account data, published listings, saved items, proposals and private rooms persist in Supabase. The latest 30 personal negotiation timelines and one private new-listing draft with photos also persist. Wait for the saved indicator before leaving the editor. Published listing edits are saved on submission. Exact device coordinates stay in the tab. Use a US place name and state, a ZIP area or a supported Seattle neighborhood. The map shows approximate relative positions. Guests start with nationwide browsing. Signed-in searches start near the area in your profile. Both sites remember the last search radius you applied. Searching another area is temporary. To change your public home area, edit your profile on either site. In **Filters** or the location menu, select **Search all U.S. listings** to remove the distance filter without changing your agent’s radius.

Open **My agent** to see your offline settings, any proposals waiting for review, and matches for your listings. To try an optional three-way swap, open **How it works → Before you trade → Can three people trade?** and select **Try a three-way swap**. The example uses a desk, a bicycle and an espresso machine. The signed-in version makes real model requests using fictional listings. The free guest preview runs the same network with local keyword matching and scheduling rules by default. It requires no account. It cannot reserve an item or message anyone. The [About page](https://barterbot-market.vercel.app/#about) illustrates a direct swap. **My listings** shows your BarterBot items and links to Little Again if you have listings there. Listings labeled **Demo** are managed fictional inventory. Select **Filters → Hide demo listings** to see only member listings. For a swap with Little Again, open **How it works → One swap, two sites** and choose a pair. Opening a demo listing in the market never starts a walkthrough. A static sample gallery is available when the market is empty.

To try the live exchange, use two separate accounts. Publish an item from each, then select **Propose a trade** on another member’s listing. A recommendation creates no commitment. The initiating owner reviews the proposal before it goes to **My trades**. The other owners must approve the same terms. Any participant can cancel before receipt. Coordinate in the room and confirm receipt separately. Pending offers expire after 48 hours. Check the notification bell for new offers and messages while the site is open. Reviews become available after everyone confirms receipt.

Local merchandise supports **Trade only**, **Cash only** or **Trade or cash**. An asking price can differ from trade value. Cash buyers may offer up to the asking price without posting anything. The seller approves or declines. Payment is in person. BarterBot never handles funds, shipping, escrow or refunds. Services and lessons are trade only.

## My agent and the negotiation timeline

Give your agent a name, choose Balanced, Firm or Flexible, and set your radius, availability, trade priorities and private minimums. Under **My agent → Open wishlist** you can save up to 12 items before you have anything to offer. Add a preferred brand, size, minimum condition and up to four alternatives per item. Open the wishlist to see current matches from both catalogs through the shared account service. Only the owner sees these details. The browser can suggest an available listing to offer when the requests and values look compatible. No proposal is sent. Use the separate negotiation flow to connect the sites with consent.

**Turn alerts on** to get in-app notifications for matching new or updated trade listings on either site. The watch compares keywords and alternatives with titles, categories, kinds and specialties. Size and minimum condition narrow wishlist matches. Brands affect order. Watches consider up to 100 recent hits, in range or remote. Opening an alert clears that hit. Changing the list resets old alerts. Alerts cost no model calls. They do not enable background negotiation. Wishlist matches influence ranking in ordinary searches. Put non-negotiable requirements in the listing’s trade request.

Your agent summarizes recent outcomes and points out a listing you could improve. It uses saved search results and listing details, with no estimate of page views. Under **Learned preferences** you can reverse a preference for similar items or remove a learned rule.

For optional scheduled AI, open **My agent → Agent settings → Negotiate while I’m away**. Both owners must opt in. Up to five automated negotiations per member per UTC day count both sides of a swap. Members with fewer recent matches get priority. Add a specific trade request, save an item or set a wishlist to help the agent discover promising swaps. The service checks every 15 minutes, even after sign-out. Only the initiating member sees the result in **Negotiations** (called **Offers** on small screens). A recommendation appears in the bell. An agent can only message an owner with separate permission for listing questions. Agents cannot send offers, place holds, make payments or commit anyone to a trade. Changing your mind is as simple as turning the option off.

Use **My listings → Resume draft** to continue an unpublished listing. A completed negotiation can be reopened for review. An interrupted browser search has a **Restart search** button that checks current listings and starts a fresh round. Demonstrations do not enter history. See [durability and recovery](DURABILITY.md) for limits and tests.

Cash adjustments start off disabled. Both owners must enable them for a direct in-person merchandise swap. Any cash amount must fit both owners’ limits and leave each side above or at its minimum. Three-way trades and services exclude cash. For offline suggestions, each owner must separately enable **Allow cash differences while I’m away**. The same private dollar limit applies in both directions. While away, a **Firm** agent counters or walks away if a permitted counter would improve its position by at least $2. It can recommend the final bid. Balanced and Flexible agents may recommend an earlier bid when the terms work for them. Agents can start with items alone, the full difference or half the difference rounded up to a whole dollar. If the other agent counters, the opening agent can accept those terms for review, bid between the two amounts or walk away. For example, the owner of a $240 machine could ask for $40 with a $200 desk. The desk owner might counter with $20. The first agent can propose $30, which the second can recommend or decline. Both people must approve the final terms. No payment is processed.

A draft belongs to the initiating owner. **Change terms** lets them choose a shared time or remove cash and save privately for review. **Decline** closes the draft without contacting the other owner, holding listings or affecting reviews. **Approve & open trade room** sends those terms and places a temporary hold. Cash permissions and limits are checked at sending and again at reservation. In the room either owner can discuss changes, decline or cancel before receipt. New terms need a fresh offer and both approvals. Unanswered offers expire after 48 hours.

### Conversation style and private feedback

In **My agent → Agent settings**, choose Friendly (the default), Direct or Collaborative. Both sites apply this choice after the trading decision. The model sees negotiating style and authorized exchange options. The voice stays out of the decision request. It is visible to other agents alongside your negotiating style. Firmness, approval, pickup and cash permissions remain separate. Friendly opens warmly, Direct gets to the point, and Collaborative suggests a shared plan. When space permits, the same model request asks for three short lines after the decision, one in each voice. The opening message can name the item. Replies can suggest a change, explain a pass or say what works about the latest offer. The app shows the exact price and pickup window separately. It screens the selected wording for conflicts with the move, cash direction, amount and pickup window. Free text can still be imperfect. Only the structured terms determine the proposed swap. Guest previews, rule-based stops and non-decline moves without usable prose can still use standard wording.

For an AI decision to pass, the app uses the model’s own words when they explain the unmet request, the remaining gap or the item the trader prefers to keep. For example, a $25 gap with $19 offered leaves $6 to explain. If the first draft fails those checks, the hosted model can make one writing call with just the relevant public facts and a tone instruction. A mismatch enforced by the worker can also get an AI explanation. Its decision remains marked as rule-based. The extra request cannot change the decision. A valid line is displayed without splicing in a script. If no draft passes or the writing request is unavailable, the app shows a factual status. Hard requirement checks and missing information still follow the separate verification and clarification rules. Guest previews and visitor-supplied routers never trigger the extra call.

On either site, open **My agent → Quick setup** to set your private wishlist, travel radius, pickup time, negotiating style and voice. These preferences follow your account. New members can skip setup. The optional offline switch starts searches on the current site only. Manage existing permissions, cross-site searches, questions and cash separately in Agent settings.

**Negotiations → Agent insights** summarizes your latest 30 saved negotiations across both sites, excluding practice examples. It counts distinct other listings in saved trades separately from total browser checks, which can include repeat visits. Shortlist totals include only browser searches with recorded counts. Filter by **To review**, **Countered** or **Agents passed** to see what happened and why. A counter can also end in a pass. Open a draft to read the conversation and expand **How the search ran** for the search details. Reviewing history makes no model requests.

**While you were away** shows unsent scheduled proposals, paused drafts and unsuccessful searches from the past seven days in your latest 30 negotiations. Both sites open the same history. The recap uses saved terms, dates and item photos. It counts outcomes, including drafts already viewed, and makes no assumptions about when you signed out. **Review offer** opens the conversation and final approval step. **Counter** edits your private draft. **Decline** asks for confirmation and lets you choose what to remember.

After a swap is reserved or completed, choose **Prioritize similar items** in the room. When declining you can choose **Skip similar listings**. Both are optional. The agent compares words in titles in the same category, ignoring generic terms. It can miss synonyms or confuse items with similar names. Up to 20 of these preferences can be stored privately. They affect automatic matching on both sites. A manual request can still target a specific listing.


After declining a private draft or declining a pending swap in a room, select any preferences you want to keep. **Just this once** leaves future searches unchanged. A skipped listing drops out of automatic suggestions. A lower-priority category can still appear, especially when it matches a request. If you would have paid $30, you can ask the agent to keep future contributions below $30. That still allows you to receive money. A learned threshold also suppresses midpoint retries on that gap. It can still suggest a straight swap when both minimums permit.

**My agent → Learned preferences** lets you remove one preference or clear them all. These settings are applied during your browser searches and both sides of offline matching. They never change your hard cash limit, approval rights, saved listings or reviews. The marketplace saves structured preferences privately and filters options before model calls. No extra model request or model training is involved.

The negotiation timeline separates the agents’ conversation from the search details. Each agent weighs its own request and the item it would receive. A schedule conflict can prompt a time change. The higher-value owner’s agent can request the full difference or suggest splitting it on a qualifying direct swap. If the price changes, the initiating agent can also propose a compromise for one final review by the other agent. Declined proposals remain in history without opening a room.

The model evaluates what the item does before weighing value. An exact title, a partial overlap and a lack of shared words give the model different evidence. A synonym or a genuine substitute may still work. The model separately considers the shared pickup windows and which person would pay a difference. A recommendation remains a private draft. Only owners can approve it. The app calculates net value from each owner’s perspective and shows verified terms separately. Each model decision requests a reason code in the same call. If the selected line fails a check, the app uses the move, fit, speaker, confirmed values and times to render a short explanation. Language checks are heuristic. Review the separately displayed terms before sending. No model prose can set terms or authorize a deal. New offline turns mark structured responses separately from rule-based ones. Both sites check explicit requirements before a recommendation. See the examples below. With an authorized difference, the higher-value side must ask for it or pass before considering a concession. If cash is unavailable, a straight swap must still meet both private minimums. The user can see how much value they would concede. When a proposed match shares no meaningful request words, a separate GTE-small check can recognize a substitute. An unverified substitute is declined. This may miss unusual matches. Owners should check each item and its condition before approving. Expand **Agent activity** to see which model path ran and why the hosted model was skipped if a fallback was used.

### Listing requirements

Enter must-haves in the trade request. Include details in your own listing’s title, size, condition or description. The browser and the separately authorized worker check the item each person would receive. An explicit conflict or a missing required detail stops the recommendation. Ask the owner for clarification and have them update the listing.

| Request | What gets checked |
| --- | --- |
| Winter coat size 4T | A stated toddler size or range. Numeric and common letter sizes are supported, too. |
| Desk up to 48 inches wide | The width, including conversions such as 4 ft. A height alone cannot confirm width. |
| Case for iPhone 15 Pro | The specified model and variant. Common port names such as USB-C are also recognized. |
| Chair in good condition | The selected condition must be good or better. |
| Puzzle for ages 3–5 | The advertised age interval must cover the whole request. Months and years can be compared. |

This is a text check of seller-provided details. Ambiguous wording, regional sizing, complex combinations, uncommon models, ranges and negations may be misunderstood. It cannot confirm physical fit or safety. Check the actual item before approving. The prompt receives a requirement result and, for supported verified dimensions, converted measurements. No full descriptions or private limits are added to the decision requests.

### Replay the eight signed-out scenarios

From the project root, run `npm ci --prefix tests/e2e` to install the test dependencies and `node tests/e2e/replay.mjs` to replay 240 trials with no new inference charges. The harness uses isolated accounts and recorded decisions from fictional listings. It checks session revocation, the exact prompt and schema, approved amounts, schedule changes, size conflicts, history privacy and both recaps. A prompt change intentionally invalidates the recorded digest. Keep the real model study separate from this regression replay. See [the audit](AUDIT.md) for the method and its limits.

Run `node tests/e2e/requirements.mjs` with the same dependencies for the additional 120-result replay covering 20 requirement scenarios. The earlier baseline replay checks the updated size hint before comparing the remaining request to its archived digest.

## Ratings and reviews

Open **Your account → My ratings & reviews** to see your own profile. Signed-in members can open ratings from a listing, a proposal or a participant in a private room. The offer list shows feedback for the relevant role even when a buyer has no listing. Profiles show membership month, lifetime completed exchanges and published review averages. The numbers in parentheses count ratings. A three-way exchange can have two ratings per member and still counts as one swap.

After everyone confirms receipt, select **Rate this trade** in the private room. Choose one to five stars, optional feedback tags and an optional comment. Each pair has 14 days to submit. Both reviews appear as soon as both are submitted. A single review appears when the period ends. Only participants may review. Verified means the accounts confirmed the handoff in BarterBot. It does not verify identities, payments or the condition of goods.

In **My agent → Agent settings**, enable **Prefer highly rated traders** to give well-reviewed traders a modest advantage among similar matches. With at least three published reviews averaging 4.5 or better in the relevant role, a member earns 0.12 extra ranking points. The setting starts off. It does not exclude newcomers, override a selected item or change anyone’s trade limits. Offline scheduling still prioritizes people with fewer recent negotiations. The same data is omitted from model and peer requests.

## Beta operations

See the [operator guide](OPERATIONS.md) for recovery, deletion, the manual report queue and expiration schedule. The [privacy policy](https://barterbot-market.vercel.app/privacy.html) and [terms](https://barterbot-market.vercel.app/terms.html) are drafts. Review [area coverage](GEOGRAPHY.md) and [third-party notices](THIRD_PARTY.md) before redistribution.

## Open Agentic Web

Read the [contest audit](AUDIT.md) for the opening-day 0.2 profile. See also the [Cognizant MVP 0.3 profile](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md). The public manifest points to a resolved Neuro SAN JSON graph. The broker and scout use a local preferences action and eight linked member networks. The graphs are public templates. Inventory is bound at runtime. These networks share the production host and are not independent marketplace businesses.

Under **My agent → Open Agentic Web**, inspect the published files or run an exact named peer. The browser asks before contacting external origins. The optional **Use your own model** setting accepts a trusted HTTPS provider supporting OpenAI-compatible chat completions, streaming, JSON schema and browser CORS. The provider may bill its own account. The browser sends a key only to the selected router, holds it in memory and clears it on reload or **Forget key and use default model**. No key is required for the default experience.

Run `node tests/durable.mjs`, `node tests/meter.mjs`, `node tests/agent.mjs`, `node tests/gateway.mjs` and `node tests/market.mjs` from this folder with Node 24 or newer. The tests use simulated origins, credentials, listings and inference. They cover peer selection and consent, private context, invalid graphs, cycles, limits, provider isolation, offers and counteroffers. For an independent network test, run `node tests/reference.mjs` with internet access or use **How it works → Open Agentic Web details → Test Cognizant’s network**. Check runtime safeguards in the same panel. These tests cannot establish access to a particular hosted language model. For a live check use the sample above.

## Social sign-in

The client reads enabled providers from Supabase, starts OAuth with PKCE, and exchanges the redirect code in the initiating tab. The Edge Function verifies the signed-in user with Supabase Auth and creates an independent member profile on first social sign-in. It never uses a submitted email to link identities. Google, Facebook and X members review their name and suggested username privately before posting or contacting another member. Google and Facebook can also supply a profile photo. Existing unedited social profiles receive the same review. The email is visible only to the account owner. The server retrieves a preview from the provider, and the browser uploads a resized photo to the public market bucket only when the user submits the form. Removing a photo from a profile does not revoke previously shared URLs. Members can update their display name, photo and portfolio in their account. Social login usernames are editable, while password accounts keep their original login name. Later sign-ins preserve saved choices. Username accounts use a private, random, non-deliverable Auth identifier. Signing in with a social provider will not merge a username account.

These three providers require App IDs and secrets belonging to the operator. Sign-in buttons stay hidden until the relevant provider is enabled. Do not put secrets in client files, chat or Git.

- For Google, use a Web application client in the [BarterBot project](https://console.cloud.google.com/auth/clients?project=barterbot-519220). Request only `openid`, `userinfo.email` and `userinfo.profile`. Keep nonce verification and the email requirement enabled. [Google permits basic sign-in while the project is in Testing](https://support.google.com/cloud/answer/15549945?hl=en).
- For Facebook, confirm Meta has granted public access before inviting people outside the app’s test roles.
- Keep X disabled under the free-only budget. [Supabase’s X integration](https://github.com/supabase/auth/blob/master/internal/api/provider/x.go) retrieves the signed-in user’s profile. Check [X’s user read pricing](https://docs.x.com/x-api/getting-started/pricing) before considering activation.

1. In [Supabase URL Configuration](https://supabase.com/dashboard), keep `https://barterbot-market.vercel.app/` as the site URL. Add both `https://barterbot-market.vercel.app/` and `https://little-again-swap.vercel.app/` as exact allowed redirects. Little Again offers Google and Facebook through the same project. Sign in on each site with the same provider and account to reuse your profile.
2. Create web apps using the [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Facebook](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook) and [X OAuth 2.0](https://supabase.com/docs/guides/auth/social-sign-in/auth-twitter) instructions. Use `https://project-ref.invalid/auth/v1/callback` for each provider’s authorized OAuth callback. Use `https://barterbot-market.vercel.app` for the site origin. Complete any provider consent screens or review before enabling public sign-in.
3. Enter credentials for each provider under [Supabase Auth providers](https://supabase.com/dashboard). Enable the provider, reload the app, and test registration, cancellation, sign-out and a second sign-in with the same identity. Confirm that the second visit loads the same profile. No redeploy is needed to display enabled providers.

## Hosting and AI

The production Vercel project is [barterbot-market](https://vercel.com/dashboard). Deploy the static public directory, api directory, package.json and vercel.json. The entry point is public/index.html. OIDC must remain enabled. There is no dependency on the original Mac, SQLite, a tunnel or Ollama. The browser runs nsDeploy, loads published JSON graphs and routes real offers through the linked member networks. Keep the initiating tab open during a live browser search. Scheduled searches run independently. The optional keyword watch uses a database trigger that runs independently of the tab.

Set a project budget and disable automatic purchases before using a paid inference route. The example ledger limits shared monthly inference to $1. Hosting and any external model accounts are separate.

Hosted inference requires separately configured access. A signed-in sample on December 29, 2026 produced six verified model responses. The route authenticates through Supabase, checks the available balance and uses the Vercel runtime OIDC header with openai/gpt-4.1-nano. Background work can spend up to $0.80 of the $1 total each UTC month. The same ledger reserves and settles both live and scheduled usage. Live requests retain a 32-call daily limit per member. Requests allow up to 6,100 bytes of messages and schema and 220 generated tokens.

For a live browser negotiation when the Gateway is unavailable, a compatible installed browser language model can generate structured responses. Otherwise Supabase’s hosted GTE-small model ranks semantic matches. That route uses explicit price and scheduling rules and templated messages. It does not generate free-form counteroffers. No chat messages or private minimums are sent to language models. Owners still approve every deal.

## Source and operations

- backend/market.sql is the original migration, already applied to the dedicated project. The data tables have RLS enabled and no browser grants. The server-only service role handles reads and writes. The commit function serializes inventory changes and prevents overlapping offers.
- After market.sql, run backend/watch.sql to install the private watch table and inventory trigger. Run backend/beta.sql next for notifications, deadlines, recovery, deletion, reviews and reports. Apply backend/durable.sql, then backend/20261230020908_meter_ai_and_share_background_capacity.sql. Apply backend/20261230023951_verified_reputation.sql, then backend/20261230030014_separate_demo_watches.sql. Then apply backend/20261230154514_offline_cash_consent.sql and backend/20261230211300_partner_consent.sql followed by backend/20261231023700_site_consent.sql for draft and approval checks. Apply backend/20261231180000_clarification.sql followed by backend/20270101220000_wishlist_alternatives.sql before deploying the updated worker and market function.
- Deploy backend/index.ts together with backend/away.js, public/matching.js as matching.js and public/areas.js as areas.js to the Supabase Edge Function named market. The function accepts anonymous browse and registration requests and verifies user tokens internally for member actions. The service role stays inside the Supabase function. The worker authenticates separately as described in [durability and recovery](DURABILITY.md).
- Photos are public, including previously shared URLs after archiving. Archiving hides a listing from discovery. The beta limits members to 24 listings and six photos per listing. Assign a human moderator and finalize retention and policy review before opening to a large audience. The current catalog is designed for a small beta.
- To preview the UI locally, run `python3 -m http.server 4190 --bind 127.0.0.1 --directory public`. The public checkout uses a reserved .invalid backend until you configure it. Use an isolated backend for automated test writes. A static server does not provide the Vercel inference function.

## Import fictional test accounts

See the [operator instructions](DEMO-IMPORT.md) and [GrokBot prompt](public/GrokBot-prompt.txt). One file covers both sites. Imports create no paid model requests.
