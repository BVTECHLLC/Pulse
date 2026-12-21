# Outreach and publishing operations

Start at [BVTech LLC → Outreach](https://portal.bvtech.org/dashboard?tab=outreach) as the owner. The board reads existing records. Refreshing it does not send, publish or run a search. Contact and permission details are private. Keep screenshots and exports out of public repos.

## Operating limits

* The mailbox permits at most five outreach attempts in a rolling 24 hours, spaced by at least 15 minutes. A lower configured target applies. This is an application ceiling, never a guarantee of delivery or a quota to fill.
* The business send window is 9 a.m. to 6 p.m. Central on weekdays. The observer queue shares the ceiling and has a separate one-invitation limit and daytime window.
* PULSE_OUTBOUND=off stops both. Leaving it unset places control in the portal. An explicit live setting takes precedence over the portal switch. PULSE_OBSERVER_DELIVERY=off stops the observer queue independently. Check the effective settings after any restart.
* Do not reset recent attempts, opt-outs, bounce holds, organization holds or history to get around a restriction. Resolve Microsoft restrictions with the tenant administrator, review nondelivery reports, and let the automatic checks re-establish current mailbox history. An unconfirmed attempt requires inspection in Sent Items and provider records. Never automatically retry it.

## Daily work

1. Check the last completed automatic run. Investigate a stale scheduler using the service logs and database connectivity. A manual maintenance run cannot dispatch mail. Review each daily search independently, including partial results and retries.
2. In Business review, inspect the official source, service fit, current need and stated purpose of the mailbox. Reject stale, generic or unrelated listings. Verify that the sender identity, valid postal address, reply inbox and public opt-out are working. Choose a documented opt-in only when the recipient actually opted in. An owner decision is a different record. Approval does not guarantee a send.
3. In Court observers, check first-party evidence that a program welcomes independent observation requests. Discovery grants no permission. Record permission separately, inspect the plain invitation and explicitly schedule one organization at a time. Withdraw permission or cancel queued work from this view. Never import this list into a sales campaign. Do not use case details, endorsements or requests to influence participants.
4. In Contact history, inspect individual flags, email history, replies and holds. Status counts overlap. The map uses market centers, not exact addresses. The activity chart uses Central dates. A CRM entry or a provider response does not establish inbox delivery.
5. Check [Publishing](https://portal.bvtech.org/dashboard?tab=outreach&view=posts) for queued work, connectivity, next windows and receipts. Inspect the canonical page for each article and the actual profile for social posts. An IndexNow submission requests crawling. Autumn's memorial requires human review. Avoid automatic resubmission of uncertain deliveries.

## Recovery and continuity

The public [opt-out form](https://bvtech.org/optout/) accepts manual addresses and links from messages. Verify with a reserved test address. Check the confirmation and suppression record, including after restoring backups. A GET alone must never change preferences. Keep old links working.

Preserve the database, encryption keys, consent records, reservations, mailbox configuration and suppression history as one recovery set. Before allowing dispatch after a restore, reconcile later opt-outs and attempts from the current system. Keep dispatch off if anything is missing. Store recovery credentials and renewal instructions in the owner's access-controlled vault. Maintain a second authorized operator. Review provider permissions and expiring tokens monthly.

For publication failures, inspect the source commit, CI and public page before intervening. BVTech may prove a content build using a revision-specific Cloudflare receipt when GitLab has no pipeline. A stale receipt or an explicit failed pipeline does not confirm publication. Resolve the specific issue without creating empty commits, automatic reverts or repeated posts.
