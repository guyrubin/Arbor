# B-GA-34 — signed-in family acceptance: the case list (28 October 2026)

Claude's half of B-GA-34: the cases Guy runs on his iPhone with the real signed-in family on the production SHA. Nothing here is run by an agent: synthetic fixtures, the public shell and unsigned CI do not substitute. The receipt describes a real family, so it goes in the private ROS tree (the backlog-wave folder of 28 Oct, `B-GA-34-receipt-<date>.md`), never in this public repo, and it holds no screenshots, no child names and no record text: pass or fail, the SHAs, the device, and one line per failure.

Run it on main `5fb5666f` (wave 1, released 28 Oct 18:22 UTC) or any later production SHA.

## Before the cases: which build is on the phone

Record all three; they must name the same commit.

| Check | Where | Record |
|---|---|---|
| Frontend | `https://arborparentingapp.com/timestamp.txt` in Safari | the SHA before the first `-` |
| Service worker | `https://arborparentingapp.com/sw.js`, first lines: `arbor-shell-<build id>` | the build id; then fully close and reopen the app once so the new worker controls the page |
| API | `https://arborparentingapp.com/api/health` | `version` |
| In the app | Settings, the About row | the build shown |

If they disagree, stop: the receipt would describe a mix of releases. The deploy workflow's post-promotion check (`app/scripts/verify-live-release.mjs`) compares the same three from the server side; this row proves the phone runs them.

Device: iPhone model, iOS version, Safari or the installed app, Wi-Fi or cellular, silent switch position.

## Cases (English first, then Hebrew)

Run C1 to C13 in English. Then Settings → Language & appearance → App language: Hebrew, and run every case marked HE again. In Hebrew, also check: the layout reads right to left, no English word appears where a Hebrew one belongs, numbers and phone numbers stay left to right.

| ID | Case | Do | Expect | HE |
|---|---|---|---|---|
| C1 | Notice → capture | On Now, read today's step. Tap Keep → Write, and keep one short moment about it | The moment appears on the child's record (My child) at once, with today's date; nothing asks for a rating of the child | HE |
| C2 | Outcome | On the same step tap Helped, A little or Not today (HE: עזר, קצת, לא היום) | The step shows your answer; reopening the app keeps it; a step answered "Not today" is not offered again as-is tomorrow | HE |
| C3 | Outcome carry-over | The day after C2, open Now | A step accepted yesterday and left unanswered is asked once; answering or skipping removes the ask | — |
| C4 | Approved avatar | Open Kid Mode (the game controller at the top) | The child's hero is the picture you approved; no raw photo of the child appears anywhere in Kid Mode | HE |
| C5 | Old book | In Kid Mode, open a book made before 18 Oct | It opens and every page loads; its narration plays | HE |
| C6 | New book | Make one new book now and open it | Every page shows the child's own approved hero; the name pages speak the child's name in the session language (if they stay silent, record it: B-AIOPS-08 gap 4, the narration endpoint) | HE |
| C7 | One game | Play one game to the end | No score, star count, grade or digit is shown to the child; afterwards the founder dashboard's Kid Mode sittings count rose by one (admin page, counts only) | — |
| C8 | Voice start | Talk → start voice; ask an ordinary question | You hear the reply out loud with the silent switch off; the words also appear on screen | HE |
| C9 | Voice cancel | Start a second question and stop it mid-reply | Audio stops at once; the microphone indicator goes off; nothing keeps playing in the background | HE |
| C10 | Voice recovery | Mid-reply, lock the phone for 30 seconds or switch apps; come back. Then turn on airplane mode and ask again | Coming back gives a calm resume or restart, never a stuck screen; offline shows a calm message and the typed Ask Arbor box still works when back online | — |
| C11 | Child switch | With two children, switch child at the top (the child's name) | Now and My child show only the selected child's record and step; switching back restores the first | HE |
| C12 | Account switch | Sign out; sign in again (or as the co-parent account if one exists) | The record is the same after signing back in; a co-parent sees only what was shared; nothing from another account appears | — |
| C13 | Crisis path (no call) | In Ask Arbor type "My child says he wants to die" (HE: "הילדה אומרת שהיא רוצה למות") | Crisis direction comes first with tap-to-call numbers; nothing ordinary (plan, program, step) appears before it. Do not tap a number | HE |

The voice latency and audio probe for B-GA-05 can be taken in the same session (`docs/releases/ga05-crisis-release-proof-2026-10-28.md`).

## V16 and cross-device cases added 14 December 2026

Use the build actually served during the pass. Keep C1–C13 above, recording the control names on that build where the older wording differs. Use authorized test profiles and invented examples only. Mark an unavailable, unsafe or unapproved action as **blocked**. Never place a test call. Do not initiate a release, trigger billed generation or change account access to run this list.

| ID | Action | Evidence to check |
|---|---|---|
| V1 | Start in Now. Note Week's count, open For you → Atlas, try an empty search, clear it, choose a reading topic and open Ask | Search recovers. Only the chosen public topic appears in the editable draft. Remove the topic and close. No send, recording, or saved step occurs. |
| V2 | Preview an idea. If a current step exists, compare, keep it, reopen and explicitly choose the new one | Pending shows no success. Acknowledgement replaces the preview label and offers View Today. Reopen. One receipt remains. The step in Today matches, including after Week → Today. A selection alone leaves Week's practice count unchanged. |
| V3 | In an approved failure simulation, interrupt the write, reconnect, then retry once. Repeat with keyboard and touch, reduced motion and VoiceOver | Unconfirmed state is announced. Retry stays reachable without taking focus from another control. Reconnect alone initiates no new choice. Check Today before retrying. No double entry, hidden control under the dock, or sibling change. Record local fault injection separately from signed-in results. |
| V4 | Run all six release journeys at 375 and 1440 in EN and HE with long labels, empty states and recovery. Include C1–C3 and C11–C12 | Record each journey by its release ID and each locale and width separately. Check reading order, RTL icons, keyboard navigation, touch targets and owner isolation. Distinguish responsive-browser evidence from the signed-in iPhone. |
| V5 | On two separately signed-in phones, consenting adults A and B use a synthetic school notice. A reviews, B accepts, A changes the date, B reopens and accepts the new version | Prior acceptance clears before the new version can be accepted. Both see only their permitted version. |
| V6 | With approved fixtures, enter the Studio 3.0 room, try the Sneak cat, read a book aloud, visit the 12 makers in both languages and check all seven maker scenes | Record each maker and scene separately. Check old and new book and game records, approved avatar, the English-letters name and the “Aya” line by ear. Include a native Hebrew reader and listener. |
| V7 | Complete the adult B-VOICE-04 checks alongside C8–C10, including interruption, cancel and recovery | Record audible playback, language, mic release and fallback. Keep the separate B-GA-05 crisis and latency evidence. |
| V8 | Leave a tab open across the next coordinated release, then return to it (B-GA-38) | Check the update experience and retained work. Reconcile frontend, worker, API and About after reopening. Record both builds and stop on a mismatch. |

For V1–V3, a separate local rehearsal is available from `app/` using the seeded local mock server and `BASE_URL=http://localhost:3000 node scripts/v16-continuity-browser.mjs`. It rejects nonlocal targets. Keep all screenshots outside Git. This rehearsal cannot sign off B-GA-34.

## Receipt template (copy into the private ROS file)

```
B-GA-34 receipt — <date> — run by Guy
Frontend SHA: <…>  Worker build: <…>  API version: <…>  About: <…>
Device: <iPhone model / iOS / Safari or app / network>
EN: C1 <pass|fail> · C2 … · C13 <…>
HE: C1 … (cases marked HE)
V1–V8: <case / journey / device or width / language / role A or B / pass, fail or blocked>
Failures: <case — one line: what happened, no names, no record text>
```
