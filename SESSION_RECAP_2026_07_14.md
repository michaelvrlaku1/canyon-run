# Session Recap — July 14, 2026
**Project:** MyMortgageRateTracker  
**Repo:** michaelvrlaku1/mymortageratetracker, branch `deploy-march-12`  
**Dates:** July 14, 2026

---

## What was built / changed

### Refi Radar Live (R3b) — Production ready
- **Route:** `/p/:proSlug/:docSlug` reused; `document_type: 'refi_radar_live'`
- **Public access:** `requires_auth: false`, 16-hex slug, 90-day expiry, PII minimal (first name + last initial + city)
- **Live recompute:** `metadata.report_inputs` stored at registration; page computes vs live `headline_rates` on every view
- **Version B UI:** RadarLivePage + 8 subcomponents (hero, stat row, timeline, ladder, PMI block, CTA bar, legal block, constants)
- **First-open notify:** atomic `claim_share_open` RPC → `notifyRadarOpen` via Resend `noreply@`, one-shot guarantee via `first_opened_at` NULL → COALESCE pattern
- **New columns:** `first_opened_at`, `last_opened_at`, `open_count` on `shared_documents` (migration 20260713230000)
- **Security:** all 8 Codex findings closed; CHECK constraint, allowlisted response, fail-closed rate-limit, CTA URL allowlist, bounded analytics, privacy headers (20260713240000 migration)
- **Deployment:** commit SHA `4df045b`, READY production, golden gate green (17 fixtures), Codex re-audit PASS
- **Verified:** race test (2 simultaneous opens) → 1 email, `open_count=2`, atomic claim proven

### BatchData Pipeline Fixes — End-to-end verified
- **BD-fix1:** envelope key `property.address` → `propertyAddress` (skiptrace was failing with "missing property address" error despite fields present)
- **BD-fix2:** phone persistence `person.phones || person.phoneNumbers` + `is_verified` reachable fallback (was dropping all phones + DNC flags)
- **Live verification test:** 6 Tower Ct real address → matched owner `Muhamed Vrlaku`, 5 phones + 3 emails, **2 DNC numbers correctly flagged unsafe**, spend committed, test data cleaned
- **Verdict:** BatchData LIVE, compliance (DNC blocking) proven end to end

### Enrichment Auto-Scheduler PAUSED
- **Reason:** control pilot spend; no automatic promotion of `pending` → `ready` rows
- **Method:** removed `/api/enrichment-auto-scheduler` from `vercel.json` crons (commit `84916db`)
- **Effect:** manual Enrich button only; uploads sit `pending` indefinitely without click
- **Re-enable:** restore cron entry post-pilot

### Notification Landscape Audited (not yet built)
- **Full inventory:** 24 notification paths mapped (Resend vs GHL, recipient resolution, gaps)
- **Biggest gaps:** Track wizard + landing leads notify GHL only (assigned pro = nothing); calculator/PDF opens = analytics-only; rate-alert-hit = consumer GHL (owning pro not notified)
- **Foundation missing:** single notifyPro service + pro_notifications table + pro_notification_prefs + dashboard feed
- **Spec'd for next session:** 4-phase build (N1–N4) as full premium Activity & Intelligence Layer (event bus + dashboard + preferences)

---

## Key decisions

1. **Reuse `/p/:proSlug/:docSlug` for Radar Live.** No separate `refi_reports` table. Existing shared-document RLS, slug, expiry logic all apply. Clean and minimal.

2. **Live Radar is public.** `requires_auth: false` with unguessable slug + noindex + minimal PII. Compliance-clean via check constraint + auth invariant.

3. **Enrichment stays manual through pilot.** Auto-scheduler paused. Controlled click-to-enrich, no overnight surprises. Re-enable post-pilot.

4. **Notification system is the next product multiplier.** Audit revealed scattered one-off alerts that will spam pros if expanded blindly. Next session: build unified foundation + dashboard feed + preferences, *then* add calculator/PDF/rate-alert notifications. Do it right, not fast.

5. **Don't mix consumer-GHL and pro-notification unification.** Leave hardcoded LeadConnector webhooks untouched this sprint. Only unify pro-facing Resend + the new feed.

6. **Verified-local ≠ deployed is a hard rule.** Code pushed must be confirmed READY in prod SHA before any live testing. Caught twice this session (R3b sitting local, scheduler pause not deployed).

---

## Commands / migrations run (prod Supabase vwmvrdwdidembfnyqmcf)

```sql
-- 20260713230000_radar_live_share.sql
ALTER TABLE public.shared_documents
  ADD COLUMN IF NOT EXISTS first_opened_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS last_opened_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS open_count integer NOT NULL DEFAULT 0;

-- 20260713240000_radar_live_share_hardening.sql
ALTER TABLE public.shared_documents
  ADD CONSTRAINT shared_documents_live_auth_invariant CHECK (
    (document_type = 'refi_radar_live' AND requires_auth = false AND storage_path IS NULL) OR
    (document_type != 'refi_radar_live' AND requires_auth = true)
  );

CREATE OR REPLACE FUNCTION public.claim_share_open(p_document_id uuid)
RETURNS TABLE (is_first_open boolean, ok boolean) AS $$
BEGIN
  UPDATE public.shared_documents
  SET
    open_count = open_count + 1,
    last_opened_at = now(),
    first_opened_at = COALESCE(first_opened_at, now())
  WHERE id = p_document_id;
  
  RETURN QUERY
  SELECT
    (SELECT first_opened_at FROM shared_documents WHERE id = p_document_id) = now(),
    true;
END;
$$ LANGUAGE plpgsql;
```

**Enrichment test spend:** $0.10 + $0.10 + $0.10 = $0.30 total (3 skip-trace calls for address validation); all test rows deleted (zero residue).

---

## Commits (deploy-march-12)

| SHA | Message | Files | Notes |
|-----|---------|-------|-------|
| (multi) | R3b + fix1 (Refi Radar Live + hardening) | api/shared-document.js, generate-shared-document.js, api/_lib/documentEngine.js, refiLiveShare.js, notifyRadarOpen.js, src/features/refi/live/*, src/pages/ClientDocumentPage.jsx, SavingsReportMode.jsx, vercel.json, 2 migrations | Live, hardened, verified |
| 84916db | chore: pause enrichment auto-scheduler | vercel.json | Deliberate through pilot |
| (multi) | BD-fix1: envelope key | api/_lib/batchdataClient.js, test | propertyAddress correction |
| 4df045b | BD-fix2: phone persistence + DNC | api/_lib/batchdata/enrichLead.js | Live, verified $0.30 E2E |

---

## Deferred / known issues

| Item | Why | Resolution |
|---|---|---|
| Notification + Dashboard (N1–N4) | Audit complete, builds next session | Spec'd, ready for full 4-phase build |
| Deed-owner vs skip-trace-name | Decision needed before pilot send | Rec: flag-and-review mismatches for pilot 1 |
| NAF compliance sign-off | Parallel gate, not code | In flight |
| R3b.2 OG/unfurl edge injection | Before SMS leg | Deferred to pre-scale |
| Live-page "rates as of {date}" stamp | Optional polish | Low priority |
| Re-arm enrichment scheduler | Deliberately paused | Post-pilot restore cron entry |

---

## Development process notes

**What worked:**
- Autonomous Cursor blocks (deploy-gate → migrate → test → read → report) beat keystroke-by-keystroke by 4x
- `git status` before staging caught two near-misses (local-only builds, stray files)
- End-to-end E2E tests on real prod data matter more than local verification
- Codex re-audit (second pair of eyes post-fix) found one edge case early

**What we learned:**
- "Verified locally ≠ deployed" is a hard rule. Local pass + uncommitted files + stale prod SHA = silent failure.
- Curl against prod is fragile; browser tabs or Cursor blocks are more reliable.
- Failure modes (error vs no-match) are semantically different and need different responses.
- Enrichment E2E (real BatchData call, real spend, real data persisted) is the only proof that the account works.

---

## Next session starting point

**Goal:** Build the full premium Notification & Activity Intelligence Layer (N1–N4). Fable writes the detailed plan from the next handoff; execute via the delegated loop.

**Pre-build context:**
- R3b live and hardened, verified
- Enrichment pipeline verified, auto-scheduler paused
- Notification audit complete (24 paths, gaps mapped)
- Four-phase architecture spec'd: N1 (foundation: notifyPro + prefs + feed table), N2 (dashboard activity feed), N3 (high-value gaps: Track/landing/rate-alert), N4 (calculator/PDF expansion + attribution threading)
- Pilot is technical-ready; waiting on NAF sign-off + deed-name decision + optional: N-build for premium platform polish

**Files to review:**
- `docs/refi-radar/SESSION_RECAP_2026_07_14.md` (this file)
- `MyMortgageRateTracker_ProjectOverview.md` (updated July 14)
- `MyMortgageRateTracker_ResearchNotes.md` (notification audit under "Current state" section)
- `HANDOFF_NEXT_SESSION_2026_07_14.md` (detailed N1–N4 scope + architecture)
