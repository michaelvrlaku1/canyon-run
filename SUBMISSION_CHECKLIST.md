# SUBMISSION_CHECKLIST.md — Ship Day Runbook (Wednesday, Jul 15 2026)

> **Hard deadline:** Wed Jul 15, 2026 · 9:00 PM EDT. **Internal target: Devpost by NOON EDT.**
> Devpost is editable after submitting — get the submission in early, then keep improving.
> Owner column: **M**=Mike, **R**=Rian, **CC**=Claude Code, **Cx**=Codex. Times are EDT.
>
> **The live demo post IS the submission.** Judges evaluate community play on the post.
> Do everything in order; do not skip the pre-flight. Check each box as you go.

---

## T-1 (Tuesday night) — pre-flight so Wednesday is calm

- [ ] **M** — Final green bar: `npm run type-check && npm run lint && npm run test && npm run build` — paste output, all four green.
- [ ] **M/R** — Audio (music + 5 SFX) is committed in-repo and wired — **phone-verify the mix is audible** (not just present). Ghosts render on-track.
- [ ] **M** — Confirm **calm motion only** on the boards: no strobe/blinking (fixed) — one-time load animation + smooth countdown, nothing looping except the optional Ignition breathe.
- [ ] **M** — Phone-verify the full loop once end-to-end (RIAN_TEST_SCRIPT Beats 1–8), zero P0 flags.
- [ ] **CC** — Confirm launch kit committed: `DEVPOST_DRAFT.md`, `LAUNCH_COMMENTS.md`, `SUBREDDIT_COPY.md`, `VIDEO_SHOTLIST.md`, `APP_LISTING.md`, `RIAN_TEST_SCRIPT.md`.
- [ ] **M** — Devpost account ready; hackathon submission form located and previewed.
- [ ] **M** — Confirm which Reddit account/subreddit hosts the demo post; app publish permissions in order.
- [ ] **M** — Get a good night's sleep. Wednesday is execution, not building.

---

## Wednesday hour-by-hour

### 08:00 — GO-PUBLIC (publish the app)
- [ ] **M** — `npm run launch` (publishes app for review) — or confirm it's already approved.
- [ ] **M** — Verify the app renders in a real Reddit post one more time. Screenshot it.
- [ ] **M** — If review is pending, note it and proceed with the demo post on the playtest build; do not block on review.

### 08:30 — SUBREDDIT DRESS-UP (listing + community)
- [ ] **M** — Apply `APP_LISTING.md`: app name, one-line description, long description, icon (Rian's PNG).
- [ ] **M** — Confirm the listing **leads with daily-drift-rivalry** and the icon reads at thumbnail scale.
- [ ] **M** — Apply `SUBREDDIT_COPY.md`: subreddit name, sidebar/about, rules, pinned welcome post.
- [ ] **R** — Final icon/art assets in place; no placeholders visible.

### 09:30 — DEMO POST (the submission surface)
- [ ] **M** — Create the demo post from `SUBREDDIT_COPY.md` → "Demo / launch post". Title + interactive game body.
- [ ] **M** — Play a full run on the live post to confirm it works for a cold visitor.
- [ ] **M** — Paste the **pinned OP comment** from `LAUNCH_COMMENTS.md` §1 and pin it.
- [ ] **M/R** — Seed 2–3 comments from `LAUNCH_COMMENTS.md` §2 (Result Card, route-debate, squadron-flex) with real ghost codes.

### 10:30 — DEVPOST DRAFT (fill the form)
- [ ] **M** — Paste `DEVPOST_DRAFT.md` into the Devpost form: tagline, elevator pitch, inspiration, what-it-does, how-built, challenges, accomplishments, learned, what's-next.
- [ ] **M** — Confirm the draft **name-checks Retention Mechanics, User Contributions, and Phaser** and selects those + "Best App with a Hook" categories.
- [ ] **M** — Add the **live demo post link** as the project URL. Add repo link if the hackathon wants it.
- [ ] **M** — Attach a thumbnail image (icon or a strong gameplay frame).

### 11:00 — DEMO VIDEO (raw phone capture)
- [ ] **R/M** — Record the 60–90s demo per `VIDEO_SHOTLIST.md`. Cold-open on the fork-merge photo-finish.
- [ ] **M** — Confirm the six non-negotiable beats are captured (drift, fork, Landing, Result Card, retry, ghost).
- [ ] **M** — Upload the video and attach it to the Devpost submission.
- [ ] *(If the video runs late, submit Devpost without it at noon and add the video by edit — do NOT miss noon waiting on video.)*

### 11:45 — SUBMIT
- [ ] **M** — Final review of the Devpost form. All required fields filled, categories checked, demo link live.
- [ ] **M** — **SUBMIT the Devpost by NOON EDT.** ✅ (It's editable after — this is the safety line, not the finish line.)
- [ ] **M** — Screenshot the confirmation.

### 12:00 — POST-SUBMIT: keep improving (deadline is still 9 PM)
- [ ] **M** — Edit Devpost: swap in the final video if it was late; tighten copy; add any screenshot gallery.
- [ ] **M** — Post the **feedback survey** prompt in the subreddit (in-universe; no external form links — use a pinned comment thread for replies).

### 13:00 — RECRUIT PLAYERS (community play is judged)
- [ ] **M/R** — Recruit **10–20 real players** to play + post their Result Cards and ghost codes.
- [ ] **All** — **No upvote asks, no vote-brigading.** Just "play it and post your card." (Compliance + judge optics.)
- [ ] **M/R** — Reply fast to every early comment using `LAUNCH_COMMENTS.md` §3 templates. Keep the loop turning.

### 15:00 — SOAK + MONITOR
- [ ] **M** — Watch for any live errors (day-rollover mid-session, forged-run rejections behaving, error states clean).
- [ ] **M** — Confirm the countdown + Tomorrow Vote work on the live post for real users.
- [ ] **M** — Fix only true breakage; do not add features. Freeze scope.

### Through 21:00 — deadline backstop
- [ ] **M** — Devpost confirmed submitted and complete well before 9:00 PM EDT.
- [ ] **M** — Demo post healthy, comments seeded, players engaged.
- [ ] **M** — Post a "new sector tomorrow" note to prime day-2 return during judging.

---

## Absolute non-negotiables (if everything else slips, these must be true)

1. **Devpost submitted by noon** — editable after, so early + rough beats late + polished.
2. **The demo post is live and playable** to a cold visitor on a phone.
3. **Categories checked:** Best App with a Hook + **Retention Mechanics** + **User Contributions** + **Best Use of Phaser**.
4. **No external URLs in-game, no upvote asks in comments.** Compliance is pass/fail.
5. **Instant retry still < 1s** on the live build. It is the sacred criterion.

---

## Post-day: during judging (Thu Jul 16 →)

- [ ] **M** — Drop the daily re-engagement comment (`LAUNCH_COMMENTS.md` §4) each new UTC sector.
- [ ] **M** — Keep playing daily; keep the board and comments alive. Judges look at sustained community play, not launch-day spike.
