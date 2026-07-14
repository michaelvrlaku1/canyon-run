# RIAN_TEST_SCRIPT.md — Checkpoint 2 Scripted Playtest

> **Purpose:** a scripted, repeatable pass through the full Canyon Run loop for Rian
> (and the kids) to run on a real phone. Follow the beats in order, watch for the
> failure flags, and capture **Rian's 5 questions** at the end. The #1 confusion
> answer becomes the HowTo copy.
>
> **Run on:** a real phone, Reddit app, expanded post, 380px viewport, audio ON.
> **Tester:** watch silently. Do not coach unless the script says to. Confusion is data.
> **Time:** ~10 minutes for the scripted pass, then the 5 questions.

---

## Before you start (facilitator checklist)

- [ ] Latest build is live on the playtest post (`npm run dev` running, URL open on phone).
- [ ] Audio is installed and audible (music + engine hum + 5 SFX).
- [ ] You have a **ghost code** ready to hand the tester for the ghost-race beat.
- [ ] Screen-record the whole session (for the demo video AND to review confusion later).
- [ ] Do NOT explain the controls beforehand. The cold open is a test of onboarding.

---

## The scripted pass (do these in order)

### Beat 1 — COLD OPEN (onboarding test)
1. Hand the tester the phone with the post already expanded on the **Sector Board**.
2. Say only: **"Play it."** Nothing else.
3. Watch: do they find [IGNITION]? Once racing, do they figure out hold-left / hold-right on their own?

**⚑ Failure flags:** taps IGNITION but sits confused that the ship is already moving · tries to find a "start/accelerate" button · doesn't discover the two-thumb bank within ~5 seconds · tilts the phone expecting motion controls.
**➜ Note the FIRST thing that confused them — this feeds Question 1.**

### Beat 2 — FORKS (the core innovation)
1. Let them reach the first **fork** without help.
2. Watch: do they read the signage (length bar + danger pips)? Do they understand they committed to a branch after the commitment line?

**⚑ Failure flags:** doesn't notice the fork · can't tell the two routes apart · surprised that the other branch vanished · doesn't realize a choice was made.
**➜ Ask nothing yet. Note whether the choice felt like a *decision* or an accident.**

### Beat 3 — DEATH (stakes)
1. They will very likely scrape walls. Let them hit the third scrape → **SHIP DESTROYED**.
2. Watch their reaction: frustration, or immediate reach for retry?

**⚑ Failure flags:** doesn't understand why the run ended · can't find how to try again · thinks the game is over/broken.

### Beat 4 — INSTANT RETRY (the sacred one)
1. They tap RETRY (bottom-right) or double-tap the death stamp.
2. **Time it:** is the ship moving again in under 1 second? Watch for jank.

**⚑ Failure flags:** any menu bounce · any load/fade > 250ms · retry button not where the thumb expects · they hesitate because they can't find it.
**➜ This is a Day-1 acceptance criterion. Any miss here is a P0 note.**

### Beat 5 — THE LANDING (risk/reward finish)
1. On a completed run, they cross the finish and reach the **docking bay**.
2. Watch: do they try to stick it, or fly by confused? Does "PERFECT LANDING" / "HARD CONTACT" read clearly?

**⚑ Failure flags:** doesn't know the bay is a thing to do · doesn't understand the time bonus/penalty · thinks crashing the bay = they lost the whole run.

### Beat 6 — DEBRIEF + SHARE (the Wordle move)
1. On the debrief, point out the near-miss line and Nemesis line (don't over-explain).
2. Have them tap **[SHARE]** and look at the Result Card.

**⚑ Failure flags:** Result Card unreadable at a glance · doesn't understand the ghost code line · card doesn't feel worth posting.
**➜ Ask: "Would you post this in a group chat?" Note yes/no + why.**

### Beat 7 — GHOST RACE (asynchronous rivalry)
1. Hand them the pre-made **ghost code**. Have them paste it on the Sector Board and race it.
2. Watch: do they understand the amber ◇ ship is someone else's exact run?

**⚑ Failure flags:** doesn't grasp the ghost is a real rival's line · can't tell which ship is theirs · doesn't find it motivating.

### Beat 8 — RETURN-TOMORROW PROMPT (retention)
1. After a completed run, surface the **Tomorrow Vote** + countdown to next sector.
2. Have them cast the vote.

**⚑ Failure flags:** doesn't understand the vote changes tomorrow's sector · doesn't notice the countdown · no sense of "come back tomorrow."
**➜ This directly feeds Question 5 (would you return?).**

---

## RIAN'S 5 QUESTIONS (ask AFTER the full pass — verbatim, in this order)

Ask open-ended. Do not lead. Write the answers down word-for-word where you can.

### Q1 — CONFUSION
> **"What was the single most confusing thing? The first moment you didn't know what to do?"**
- Answer: _______________________________________________
- ➜ **The #1 confusion answer becomes the HowTo copy.** (See ROADMAP Sector 02.)

### Q2 — BEST MOMENT
> **"What was the best moment — the part that made you go 'oh' or want to try again?"**
- Answer: _______________________________________________
- ➜ This beat should lead the demo video cold open (`VIDEO_SHOTLIST.md`).

### Q3 — BROKEN
> **"Did anything feel broken, laggy, or wrong? Anything that stuttered or didn't respond?"**
- Answer: _______________________________________________
- ➜ Any retry-latency or input-lag report here is a **P0**. Log to `QA_FINDINGS.md`.

### Q4 — TIME + ROUTES
> **"How much time do you think a run takes? And did you understand the routes — did picking a fork feel like a real choice?"**
- Answer (time): ____________  (routes): ____________________
- ➜ If they can't articulate the fork choice, the signage/commitment read needs work.

### Q5 — WOULD YOU RETURN
> **"Would you open this again tomorrow when it's a new canyon? Why or why not?"**
- Answer: _______________________________________________
- ➜ The honest retention signal. A soft "maybe" means the return loop isn't landing yet.

---

## After the session (facilitator)

1. **Triage the ⚑ flags** into `QA_FINDINGS.md`: P0 (retry latency, can't-progress, broken), P1 (confusion that blocks fun), P2 (polish).
2. **Turn the Q1 answer into HowTo copy** — the briefing/HowTo screen should pre-empt exactly that confusion, in-universe.
3. **Re-run the script after fixes.** Checkpoint 2 passes when a fresh tester clears Beats 1–8 with zero P0 flags and answers "yes" to Q5.

**Checkpoint 2 pass condition:** cold open → forks → death → retry → landing → share → ghost → return-tomorrow, all reached without facilitator rescue, retry always < 1s, and the tester would return.
