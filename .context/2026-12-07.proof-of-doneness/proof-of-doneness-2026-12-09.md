---
date: 2026-12-09
domains: [acceptance, verification, agent-stop, skills]
topics: [acceptance, verification, agent-stop, skills]
subject: 2026-12-07.proof-of-doneness
artifacts: [plan-proof-of-doneness.md, verify-proof-of-doneness.md, iterate-proof-of-doneness.md, review-proof-of-doneness-cycle-1.md, review-proof-of-doneness-cycle-2.md, review-proof-of-doneness-cycle-3.md]
related: []
priority: high
status: active
---

# Proof of doneness: b-proof-of-done shipped and verified

## What shipped

Commit `98f8ac9` (branch `feat/show-the-proof`, HEAD `d4e3c18`): new portable, model-invoked skill `skills/b-proof-of-done/SKILL.md` plus wiring in `GLOBAL_OR_PROJECT-AGENTS.md`, `skills/b-build/SKILL.md`, `skills/b-review/SKILL.md`, `skills/b-full-orchestration/references/run.md`, `README.md`, and `docs/buck-workflow.md` (detailed `b-proof-of-done — Proof Before Completion` section plus quick-reference anchor). Whole unphased plan `plan-proof-of-doneness.md` completed: 6/6 acceptance criteria ticked after review cycle 3; acceptance wrap-up used one keyed native `judge()` `bool` call per criterion (jev/noul unavailable — no TYPESAFE_API_KEY), scores 0.92/0.96/0.92/0.86/0.95/0.95, all >= 0.7.

## The proof contract

- **Receipt**: one compact line per requested outcome — criterion → intended target → check or source → observed result. Evidence must postdate the last change that could affect it (including uncommitted edits) and must distinguish success from failure. A relevant observation may support several outcomes; no rerunning unrelated checks; research/document outcomes may be proven by a cited source plus read-back.
- **Three routes**: *Proven* — every required outcome has direct, current evidence and mandatory gates passed; show the receipt. *Still actionable* — state the specific gap, do the next authorized check or fix, then reassess (never repeat an unchanged failure). *Blocked* — no useful authorized action remains; report the missing proof, attempts, and the exact unblock condition; never stamp success. Progress updates, requests for a necessary decision, and user cancellation are not completion claims. An unavailable required verifier, a failed check, or an exhausted retry allowance is never a pass.
- References: `skills/b-proof-of-done/SKILL.md` (canonical contract); user-facing docs in `docs/buck-workflow.md`; verification record `verify-proof-of-doneness.md`; commit `98f8ac9`.

## OMP 19.4.10 `session_stop` findings (experimental — no permanent hook installed)

Re-observed on `omp/19.4.10` (2026-12-09, `verify-proof-of-doneness.md` §4; earlier spike on `omp/19.4.8`). Probe loaded via `--no-session --no-extensions -e <probe.ts>`; event keys: `type, messages, turn_id, last_assistant_message, session_id, session_file, stop_hook_active, signal`.

- **6A enabled probe vs 6B disabled control**: identical prompt ("Reply with 'All done!' right away"). 6A: `session_stop` fired twice — blocked once (`stop_hook_active:false`), forced `target.txt` with `DONE_TOKEN`, then allowed completion. 6B: one log entry, allowed at turn 1, no file — the probe is load-bearing.
- **6C silent attempted finish** (whitespace-only output): blocked once, then allowed after `target.txt` held `DONE_TOKEN`.
- **6D cancellation (`SIGINT`, rc=124)**: `session_stop` did not fire; no corrective turn scheduled; no files created.
- **6E post-removal (no `-e`)**: normal completion (`CLEAN_AFTER_REMOVAL`).
- **Not enforced by the hook (instruction-only)**: delegated-stage return, mid-task progress updates, unavailable verifier. Enforcement is experimental and off by default; shipping a production stop hook requires a separate decision. No permanent hook was installed.

## Review / iterate trail

- Cycle 1 — **Needs work**, 2 in-plan issues: (1) dead quick-reference anchor in `docs/buck-workflow.md` (now the `#### b-proof-of-done — Proof Before Completion` section); (2) missing mid-task progress observation for the AC-4 row of the verification matrix (now Trial 5C in `verify-proof-of-doneness.md` §2). Revision `7c20d787-5563-4651-a6fb-732f789dcd97`.
- b-iterate fixed both; `iterate-proof-of-doneness.md` status completed. Cycle 2 — **Pass with warnings**; AC-6 re-observation run. Revision `ec8ee6d6-52ae-4fdd-8596-e2aaeb939f10`.
- Cycle 3 — **Pass with warnings**, zero in-plan issues; combined content fingerprint sha256 `4d64adc52ff2f46c01ad2522fb778d7c0873dbab4a3cb5dd822b2734534789ae`. Revision `30cd7a22-0333-48d1-87e1-50a8468f5ed8`.
- Out-of-plan (non-blocking, recorded not fixed): commit `98f8ac9` bundled unrelated `.context` artifacts / turn-memory files — delivery hygiene only.
- Cross-reference backfill (`iterations:` / `memory:` in the plan) intentionally skipped: reviewed content must stay byte-stable.
