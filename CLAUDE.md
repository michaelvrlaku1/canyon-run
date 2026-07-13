# CLAUDE.md — PowerCoach AI · Base44 Evidence Repo

## What this repo is

- Code synced from the **Base44 prototype** of PowerCoach AI.
- Status: **prototype evidence, read-only reference.** This is NOT the production codebase.
- Production app will be built in a **separate repo**: Vite + React + TypeScript + Tailwind + Supabase.
- Backend/auth/data code here is locked to Base44's SDK and can never run independently.

## Source-of-truth hierarchy

1. **PowerCoach Product Bible** (50 markdown docs) — canonical
2. **PRODUCT-000 Canonical Product Model** — Tier-1; wins ALL vocabulary and model conflicts
3. This repo — evidence of what the prototype did; never canon

If code here contradicts the bible, the bible wins. Document the contradiction; do not "fix" it here.

## Hard rules

- **NEVER copy backend, SDK, auth, or data-layer code** out of this repo.
- Frontend patterns (component structure, Tailwind values, UX flows) may be **documented as evidence**, then rebuilt clean in production.
- **Extraction is one-way:** repo → markdown. No refactors, no bug fixes, no new features here.
- Do not run, deploy, or modify this app.
- Do not install dependencies or alter configs.

## Canonical vocabulary (use these exact terms in all outputs)

- **Framework** — a coach's packaged methodology. "The Builder" is one framework, not the product.
- **Product spine** — Coach → Framework → Program → Routine → Tracking → Feedback → Adaptation.
- **Coaching modes (MVP)** — AI-Led, Hybrid (Coach+AI). Other modes exist later.
- **AI authority** — 7-level enum (AI-AUTHORITY-ENUM is canonical over any AI-100/AI-600 conflict).
- **115 Power Score** — belongs to The Builder framework ONLY. Never a platform-level concept. If found hard-coded in shell/layout code, flag it as `FRAMEWORK_LEAKAGE`.

## Open questions extraction must answer

1. Is "Routine"/"Protocol" a **distinct database entity** or **UX vocabulary layered over Session**?
2. Full entity list with fields and types, as actually implemented.
3. Actual Tailwind theme values in use (colors, fonts, spacing, radii).
4. Complete page/route inventory and the components each page composes.

## Output conventions

- All extraction outputs are markdown files at repo root or `/docs/extraction/`.
- Primary output: `BASE44_EXTRACTION.md`.
- Use tables for schemas and inventories.
- Mark anything uncertain with `⚠️ UNCONFIRMED` and say why.
- Mark platform/framework boundary violations with `FRAMEWORK_LEAKAGE`.
- Never invent fields or routes — if it isn't in the code, it isn't in the extraction.
