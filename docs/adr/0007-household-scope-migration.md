# ADR 0007 — Household scope: the lazy carry from per-child rows, and its clock window

## Status

Accepted (A2-03, 5 Dec 2026). Records a decision already shipped on `claude/ds-wave2`; this file adds the review fixes and the stated limit of what the carry guarantees.

## Context

A2-03 moved three collections above the child: the family plan's dates to the household (`users/{uid}/householdPlanDates`, was `children/{child}/familyPlanDates`) and the parent's saved reads and read marks to the parent (`parentSavedLearn`, `parentLearnReads`, were `savedLearn`, `learnReads`). The move is lazy and never deletes (`app/src/lib/scopeHomes.ts`): a reader reads the new home, falls back to each child's old rows, copies them forward and records the carry in a marker (`users/{uid}/scopeMigrations/{name}`).

During rollout an older client still writes the old path. Adversarial review found five gaps: a late old write replaced the household row wholesale; the marker was written from a stale read; an older client's delete never reached the household; phone alerts read old rows one by one against their limit; and "late" was decided by comparing client clocks.

## Decision

- **Merge, not replace (A).** A late old write and the household copy of a date become one row (`mergeDateWrites`, `app/src/lib/familyPlan/model.ts`): the newer write is the base, every child either copy names is kept, the histories are joined, and each field group (status, schedule, request and holder, title and kind, prep) comes from the copy whose own history line for that group is later. A cancel, move or answer the household recorded after the old copy last changed those fields stays.
- **Monotonic marker (B).** The marker is written in a Firestore transaction (sandbox: one synchronous read-modify-write) and merged with what is stored at commit (`mergeMarkers`): union of carried children, the later watermark per child, union of ledgers.
- **Carry ledger (C, E).** The marker records, per carried child, every old row id the carry handled and the write time it had then. A child with a ledger is judged by it, not by the watermark: an old row absent from the ledger or with a different time was written after the carry, whatever the old client's clock said. A ledger entry whose old row is gone, while the household copy still has the ledger's time (untouched since the carry), is an older client's delete: the date loses that child, and goes when it named only that child; a saved read or read mark goes. Only a complete read (from the server, not a cache or a cut page) extends a ledger or reads a missing row as deleted. A child carried before ledgers gains a full one on its next complete read.
- **Alerts (D).** The phone-alerts job scans old rows in pages, drops rows the carry already handled before they count toward `PHONE_ALERT_DATE_LIMIT`, and reads each owner's marker once per run in batches (`getAll`).

## Consequences: the clock window that remains

Old clients cannot be changed: they stamp `updatedAt` / `savedAt` / `readAt` from their own clock and write only the old path. What still compares client clocks:

1. **Before a child has a ledger** (carried by a build before this decision, until its next complete read), a late old row is recognised only when its time is after the child's watermark. An old client whose clock runs behind the carrying device's by more than the gap between the carry and its write is not seen; that write stays on the old path (exported and erased with the child) and does not reach the household.
2. **Which copy is newer** when a late old row meets a household copy, and which history line of a field group is later, compare the old client's clock with the new one's. A skewed old clock can lose a field to the household, or win one, by the size of the skew. Children named are never dropped and history lines are never lost, whichever wins.

The window closes when the last old client is gone. The web app's worker (`app/public/sw.js`, stamped per build by `app/scripts/stamp-sw.mjs`) is never force-activated: `app/src/main.tsx` registers it and asks for an update, and the new worker takes over only after every tab or installed-PWA window of the old one has closed. So an old web client lasts as long as one of its windows stays open, with no fixed upper bound; on the next launch after all its windows close it runs the new build. The native shells bundle the web build (`app/capacitor.config.ts`) and are not yet on either store, so no native old client exists; once listed, a native build would keep its own bundle until the store update, which is a further reason not to ship native before this migration's window has closed.

No guarantee beyond these is claimed: there is no server-assigned version on old-path writes.

## Alternatives

- **Server time (`updateTime`) for old rows.** The Admin SDK sees each document's commit time, but the web client SDK does not, and the client is the one that carries. Rejected for the client; the server job and routes use the same ledger rule so both sides agree.
- **Force the update (`skipWaiting` + reload).** Closes the window at once but reloads a running game, recording or draft, which the app forbids (`app/scripts/stamp-sw.mjs`).
- **Delete the old rows after the carry.** Would end late writes being lost, but breaks the never-delete rule the export and erase guarantees rest on.
