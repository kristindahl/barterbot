# Beta operator guide

## Offers and activity

Open the bell to see unread offers, replies and trade changes. The marketplace checks the latest 150 conversations when visible, roughly every 30 seconds, and when reopened. Opening a room marks the displayed version as read. A private room refreshes every 10 seconds while visible. There is no background push, email or SMS delivery. The wishlist watch is separate.

A pending offer holds the listings for 48 hours from creation. Messages or partial approvals do not extend the deadline. The database rejects late approvals and runs the barterbot-expire job every minute to release holds. Reserved, completed and disputed exchanges are excluded. In the [Supabase dashboard](https://supabase.com/dashboard), monitor Cron and check that recent runs succeed. Verify the host clock when troubleshooting dates.

## Access and deletion

Encourage username members to save a code at registration or under **Your account → Account access and deletion**. Generating a code requires the current password and invalidates the previous code. Only the digest is stored. **Forgot your password?** requires the username and unused code. Create a new code after recovery. Old username accounts must set one up while they still have access. Never accept a recovery code through support. Social accounts recover through their identity provider.

Deletion requires the username, explicit DELETE confirmation, and a current password or a recent provider sign-in. The function deletes uploads before deleting the Auth user. If an upload or Auth step fails, the process can be partial. Have the owner retry before investigating in the dashboard. The database closes active rooms, removes their authored chat and listing content and strips their participant identifier. Remaining participants keep their side of the history. Reports can remain with removed account references. Their free text can include personal details. Review and redact it as needed.

## Reports and support

Open the restricted **Table Editor → bb_reports** in the [dedicated project](https://supabase.com/dashboard). Filter by Open and review regularly. A support request can be anonymous and an email for replies is optional. Room reports contain a conversation ID and reported participant. Listing and review reports identify the associated listing and member. Review reports may require asking which text the member means. A report does not automatically disable an account or pause a trade.

1. Triage safety, abuse and privacy requests first. Assign Reviewing to active cases. Keep reporter details private. Examine only the relevant evidence.
2. Use the correct administrative tools to restrict access or remove content after human review. Resolve outstanding handoffs before taking irreversible actions. Record the decision and close the report. No automatic email or escalation service is configured.
3. Before general release, designate a human moderator, schedule coverage, decide response times, approve a retention period for reports, counters, backups and unused images, and publish reviewed policies. The current 18+ rule is a draft policy. There is no age verification or affirmative acceptance flow.

Reviews require confirmed completion by all parties. Each participant can review each other participant once. The database records completion time on the transition from Reserved to Completed. Each pair’s reviews become visible together after both submit, or 336 hours after completion. Late submissions are rejected. Messages never restart the clock. Publication is evaluated on read, so no scheduler or AI is required.

The service-only bb_reputation function computes averages and counts over every published review and returns at most the 100 latest entries for a detail request. Keep raw review rows restricted. Names of authors and account IDs are excluded from the review panel. A cash purchase credits the first participant as buyer and second as seller. A cash adjustment to a swap still counts as a swap. Completed exchange counts include unrated exchanges. Role counts refer to exchanges, while rating counts refer to reviews.

Use tests/reputation.sql only in an isolated, migrated test database with table-owner access. The fixture temporarily disables the completion timestamp trigger in a rolled-back transaction to simulate the exact deadline. Never run it in production. Restore joined_at and completed_at along with member and room records. Check [Supabase’s leaked password protection setting](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) before widening the beta. It is currently disabled.

## Deployment

Use a separate project for development and destructive tests. Apply backend/market.sql, backend/watch.sql, backend/beta.sql, backend/durable.sql and backend/20261230020908_meter_ai_and_share_background_capacity.sql in order. Then apply backend/20261230023951_verified_reputation.sql, backend/20261230030014_separate_demo_watches.sql and backend/20261230154514_offline_cash_consent.sql in sequence. Then install backend/20261230211300_partner_consent.sql followed by backend/20261231023700_site_consent.sql and backend/20261231180000_clarification.sql followed by backend/20270101220000_wishlist_alternatives.sql. Include pg_cron support. Deploy backend/index.ts alongside backend/away.js, matching.js and areas.js using the market function name with internal authentication. Use the environment supplied by Supabase. Configure your own URLs, public client key, OAuth callbacks and allowed image origin before running a separate deployment. Keep the service key server-side. The production site uses the public directory, api directory, package.json and vercel.json. The optional generated LangChain bundle is not needed for the manual nsDeploy runner and is excluded from the release.

In Vercel, keep OIDC enabled. Check **AI Gateway → Budgets & Spend → Projects** for the barterbot-market monthly override. Do not change auto-reload or buy credits. The limit is for Gateway requests attached to this project, separate from hosting and user-selected external providers.

Follow the [worker and recovery guide](DURABILITY.md) for production-only credentials, private storage, backup rotation and disaster recovery.

### Monthly cost check

Compare the production project’s Vercel Gateway usage with the ledger. The database can be higher while jobs are in flight, if usage is missing or when inputs are cached. Inspect unsettled reservations before any adjustment. Never clear a hold solely because it is old.

```sql
select background, settled, count(*) as entries, sum(nano) / 1000000000.0 as usd
from public.bb_spend
where booked >= date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
group by background, settled;
```

## Managed demo accounts

Public examples use fictional data. The isolated tests create their own fixtures. No account credentials or data exports are distributed. For your own deployment, use accounts you control and keep fictional listings visibly marked as demos.

## Import fictional test accounts

See the [operator instructions](DEMO-IMPORT.md) and [GrokBot prompt](public/GrokBot-prompt.txt). One file covers both sites. Imports create no paid model requests.
