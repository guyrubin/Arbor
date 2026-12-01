# Program pilot read-out — B-PROG-12 verification (1 Dec 2026)

Branch `claude/arbor-prog12-2026-12-01`, based on Arbor `main` d37d003c. This note follows the 28 Oct entry (`program-pilot-readout-2026-10-28.md`) and is the dated B-PROG-12 entry for the ROS `PROGRAM.md` (the orchestrator carries it into ROS at write-back). **No production data was read to write it.** The numbers below come from the ten-family synthetic fixture in `app/src/server/programPilot.test.ts`; the first production read-out is still Guy's step.

## The PROGRAM.md entry (paste as-is)

- 2026-12-01 — **B-PROG-12 verified on current main (d37d003c) and completed (branch `claude/arbor-prog12-2026-12-01`).** Metric version unchanged: `program-pilot-v1 · 2026-10-28` (no definition moved). Added in this pass: the response states each row's denominator and window (`eligibility`), and demo/internal exclusion now goes through the cohort report's own `excludeInternal`, so both admin readers drop the same accounts. Ten-family fixture: 10 families (7 Talk Together, 3 Steady Nights; 1 internal and 1 demo excluded) · dose 4+ week 4: 4 of 7 (3 not yet eligible) · parent proxy moved by week 6: 3 of 6 (4 not yet) · child proxy moved by week 8: 2 of 3 (6 not yet, 1 missing) · bridge: 4 of 10 · D30 active: 5 of 7 (2 not yet, 1 missing) · D7 full loop: 5 of 9 (1 not yet) · paid renewal: not measured (billing). The four seed states (`prog-week1`, `prog-week5`, `prog-steady-nights`, `prog-coach`) render in EN and HE at 375 and 1280 (16 of 16 state cells reached, 0 console errors, 0 overflow, sweep law PASS). **First production read-out: still pending Guy's read and metric-version approval.**

## What each Done clause rests on

| Done clause | Evidence |
|---|---|
| All five original measures | `programDose4plus`, `parentProxyMoved`, `kidProxyMoved` (= the pack's `childProxyMoved`; the cohort readers' key guard refuses "child"), `bridgePacketSent`, `d30Active`, each reproduced on the fixture (`programPilot.test.ts`, "ten-family fixture" block) and each a count over an explicit denominator ("all five original measures are present…") |
| Both program seeds | Talk Together and Steady Nights states in `src/demo/demoPrograms.ts`, tested in `demoPrograms.test.ts`; the seed dry run lists the four enrolment rows |
| Four rendered states | `npm run sweep -- --routes development` against a mock-provider sandbox: `prog-week1`, `prog-week5`, `prog-steady-nights`, `prog-coach` × mobile/desktop × EN/HE all mounted, `dir` rtl in Hebrew, headings "Talk Together · week 5 of 8" / "מדברים ביחד · שבוע 5 מתוך 8" and so on |
| Ten-family fixture | `programPilot.test.ts` (13 enrolment records: ten families, a second child, a demo and an internal account) |
| Dated PROGRAM readout | this note and the 28 Oct note |
| D7 / W4 / D30 / paid renewal distinct and explicit | separate rows; `eligibility` text per row; paid renewal `status: "not_measured", source: "billing"`; every windowed row satisfies eligible + not yet eligible + missing = families |
| Eligibility explicit | `eligibility` in the response (below), tested verbatim |
| Gate: aggregate only, demo/internal excluded | counts and shares only, no uid, child id, date or text leaves (privacy test); demo always out, internal out unless `?includeInternal=1`; a non-admin gets 403 and nothing is read |

## Eligibility, as the response states it

| Row | Eligible when |
|---|---|
| cohort | one row per family, its first enrolment by start day; demo families always out, internal families out unless includeInternal; a family without a retention rollup stays in (and is missing for D30) |
| `d7FullLoop` | enrolment day 7 has come; counted when a completed program step in enrolment days 0 to 6 was answered at night (helped or a little) |
| `programDose4plus` | per program week n, week n has ended; counted at 4 or more step days in that week; week 4 is enrolment days 21 to 27 (the 22nd to the 28th day) |
| `parentProxyMoved` | week 6 (or the program's last week) has ended and both that week and week 1 are readable |
| `kidProxyMoved` | week 8 (or the program's last week) has ended, with a baseline and a week value |
| `bridgePacketSent` | every family in the summary (no maturity window) |
| `d30Active` | day 30 from first access has come (retention rollup) |
| `paidRenewal` | not measured here: an actual second charge is billing's record and is never inferred from use |

The 28 Oct note's "enrolment days 1–7" for D7 and "22–28" for week 4 count days from 1; the code counts from 0 (days 0–6, 21–27). Same window.

## Still open (Guy)

1. Approve `program-pilot-v1` and the denominators above for BD-25, or name what changes.
2. Run the production read once as an admin (`GET /api/admin/program-pilot`, the 28 Oct note's step 2) and paste the date and counts into `PROGRAM.md`.
3. `prog-video-consent` remains swapped for `prog-steady-nights` until video self-review has a surface (E4).
