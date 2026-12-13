---
status: completed
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
review_cycle: 3
---
Slice: phase-2-unify-improved-commands.md. Baseline 1dc3b4dccd72cb2b61e455e0d63d037e57690d05. Pass with warnings. Iterates 2/3; guardrails fixes 0/2. No in-plan defects. Docs/how-to pending. Supervisor independently verified 484 focused tests, full suite, offline Pi/OMP and installer (338 links), durable guardrails 85.2% vs 84%. Fingerprint SHA-256 8b0da805f060c7ef0a549c8cea0d6b137e53e8d78ec6ec76e11b9e8f0c159809.
```
M 100644 8e6e35b9e12b535e7fd67801f5e287a47fc863b4 AGENTS.md
M 100644 adb4ecc798739cacedc44be3aeaee66e55a11427 README.md
D 120000 537d30e9667d93f0ab79cfb315200663a7a85ec2 commands/b-commit-improved.md
D 120000 c63513b0a20066347306e976d6e3dc212ca453be commands/b-pr-improved.md
D 120000 0efe5302202daec45a99d22c0d6377b19f021991 commands/b-save-improved.md
M 100644 67e2085daf850003d30f885307d1ef7256460000 docs/buck-workflow.md
M 100644 84963aaa2d41ad22c8f078f31033770684b24412 docs/codex.md
M 100644 e5a784cb83558fb3107f90f0d088297f3ee15c6e docs/cross-platform-pi-omp-loading.md
M 100644 705ebc5d21eef5bbc8e80589b71b14f4d6835b2d docs/extension-loading.md
M 100644 8c1b01f2cc1afbe36aaacb39628cb95b8b819901 docs/oh-my-pi.md
M 100644 c90c483d8d8d85639d592c9e8c49539f56ffe2d3 extensions/b-commit-improved/__tests__/activity.test.ts
M 100644 27a43a28b4e825242e2410e20cebd1461446f3cc extensions/b-commit-improved/__tests__/branches.test.ts
M 100644 796caffad4a2763f547b16ff3fd2a85c8b71d933 extensions/b-commit-improved/__tests__/drafting.test.ts
M 100644 c6b6973e7a8b6219242191a14cc558c98f01c1c9 extensions/b-commit-improved/__tests__/wire.test.ts
M 100644 ef5889d7a1eb25908bbdb58c882332fa4f11ed19 extensions/b-commit-improved/index.ts
M 100644 766869b946bde44e8fce54dae264770a468556a0 extensions/b-pr-improved/__tests__/activity.test.ts
M 100644 9a216c972152bca22c24d3c8ea22f86273b44473 extensions/b-pr-improved/__tests__/drafting.test.ts
M 100644 f0b55a4d6646105a42028d87f0f89a6b6950bf4f extensions/b-pr-improved/__tests__/wire.test.ts
M 100644 983095dddae7de19134a03375ea2338789b7db70 extensions/b-pr-improved/index.ts
M 100644 7094cd4613b7d54f9506ee67f9c35afe0f94aa94 extensions/extension-activity.test.ts
M 100644 61a6942ad7a4d4009765c96620e581c6b7277478 extensions/git-exec.ts
M 100644 cbfddf8065664d2fde338f72130179cb673c849d extensions/index.test.ts
M 100644 c6b8dc0ab379966173d3109ad8748824af351779 extensions/index.ts
M 100644 a2c4c1c7aaefa5073c17f5e229606b3052cc9948 extensions/interactive-model-switch.ts
M 100644 966666c2a46327518ed5e12ed8f396ba4affe7df extensions/subprocess.test.ts
M 100644 30064fb56f6557b44c96d403a7873e2730d514e2 plugins/buck-workflow/skills/b-commit/SKILL.md
M 100644 b3d93b914d03bca8199465567bf92dddd6988728 plugins/buck-workflow/skills/b-pr/SKILL.md
M 100755 7f413594b752c509a498039f0d511ff82884a4d6 plugins/buck-workflow/skills/b-pr/scripts/pr-preflight.ts
A 100755 f3581f1f11bd461866721aff89b529fbc8f09577 plugins/buck-workflow/skills/b-pr/scripts/pr-publication.ts
M 100644 2563b569a9234ce4198679c2a7cad8d6e3b396c0 plugins/buck-workflow/skills/b-save/SKILL.md
M 100644 459b1f968afe5113cd718afe7ab2eece36f20011 plugins/buck-workflow/skills/git-commit/SKILL.md
M 100755 e4e425056f88637741909e39dafe86dd3854cb00 plugins/buck-workflow/skills/git-commit/scripts/commit-preflight.ts
D 100644 8bb35800d33f149ef5c597a66b7296f0a989880a prompts/b-commit-improved.md
M 100644 b1bc4d6fb73178c2bc2d7f0b9640e470496a83fa prompts/b-commit.md
D 100644 8a7d632f40df73f61679aa30bb7aada55ba1c431 prompts/b-pr-improved.md
M 100644 3f6ac2a75ecb3ed0693dc3fc01ce5bc9eb88f7e2 prompts/b-pr.md
D 100644 f81d03bd1cf90969f4dfdae0d69d8b356b61c515 prompts/b-save-improved.md
M 100644 85b9023f237c229a7f8ec67f9747bba9b82f3af7 prompts/b-save.md
M 100644 5e31a701b5caeb954d8b885709bf8748ec78a720 skills/b-eval-upstream-prs/SKILL.md
M 100644 b3d93b914d03bca8199465567bf92dddd6988728 skills/b-pr/SKILL.md
M 100644 5aba346bf9bafa6c18716f0136275ce7271fa7a0 skills/b-pr/scripts/pr-preflight.test.ts
M 100755 7f413594b752c509a498039f0d511ff82884a4d6 skills/b-pr/scripts/pr-preflight.ts
A 100755 f3581f1f11bd461866721aff89b529fbc8f09577 skills/b-pr/scripts/pr-publication.ts
M 100644 2563b569a9234ce4198679c2a7cad8d6e3b396c0 skills/b-save/SKILL.md
M 100644 459b1f968afe5113cd718afe7ab2eece36f20011 skills/git-commit/SKILL.md
M 100755 e4e425056f88637741909e39dafe86dd3854cb00 skills/git-commit/scripts/commit-preflight.ts
```
[Phase 2 configured PR target re-review](t3-thread://v2/821ce87d-5028-471d-ba3d-1dbfc43465a6/thread:delegated-task:command%3Amcp%3Aec396288-85aa-45ef-8d4d-481ffd6443a7%3Adelegate-task%3Aworkflow-reorg-p2-review3-8b0da805)
**Phase 2 cycle 3 — Standards pass with warnings.** No new in-plan defect found. All 46 changed non-`.context` paths matched the [cycle 3 manifest](/tmp/buck-phase2-evidence-0hlb1q4_/source-cycle3.txt) against `1dc3b4d`, including file modes and deletions. Overall acceptance and final guardrails remain supervisor-owned.

| Contract | Evidence |
|---|---|
| No default push; exact published SHA | The [publication helper](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/skills/b-pr/scripts/pr-publication.ts:175) checks the local branch and SHA against the authenticated GitHub ref. The [handler](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/extensions/b-pr-improved/index.ts:362) rechecks before explicit `--repo`/`--head` creation. Missing, mismatched, and unavailable API responses prevented creation; the [mutation run](/tmp/buck-p2-cycle3-tests.BBEdbI/mutation.log:5) failed all three tests when that boundary was bypassed. |
| Configured forks, explicit push, and safe diagnostics | The [wire tests](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/extensions/b-pr-improved/__tests__/wire.test.ts:349) exercised `GH_REPO` and `gh-resolved`, rejected invalid targets before fetch, rejected ambiguous or disagreeing push transports, allowed a pinned lease only after rebase, and kept synthetic credentials out of notifications. Both portable copies passed the [offline fixtures](/tmp/buck-p2-cycle3-tests.BBEdbI/smoke.log:18). |
| Read-only preview, retry, and dispatch | [Pi and OMP smoke](/tmp/buck-p2-cycle3-tests.BBEdbI/smoke.log:2) reached all three canonical handlers. First-base retry retained `--no-cache`, `--dry-run`, `--draft`, `--model`, and `--push`; preview left Git metadata unchanged. Portable loaders resolved, all six retired aliases were absent, and the [orchestrator roster](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/docs/buck-workflow.md:117) matched the phase. Portable model execution was not tested. |

**Independent checks:** Bun 1.4.5, 58 tests passed across the PR wire, preflight, and Codex parity suites. Lizard 1.24.0 exited 0 on four scoped files; the formerly rejected wire callback scored CCN 5. The PR preflight, publication helper, and PR/save skill bodies matched their Codex mirrors byte-for-byte. The supplied [focused run](/tmp/buck-p2-cycle3-tests.BBEdbI/vitest.log:6) recorded 175 passes; the [isolated installer check](/tmp/buck-phase2-smoke-g02zjz76/installer-verify.log:25) passed. The workflow-adapter backlog read timed out offline; no fallback or retention write was made.

**Inherited limits, not regressions:** `bun pm pack --dry-run` still omits OMP’s `commands/` symlinks; source-linked fallback passed, tarball-only fallback remains unproven. [Installer verification](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/scripts/install.ts:543) enumerates current sources, so it does not audit retired links left by older installs.

**Docs handoff:** Add a first-use `/b-pr` how-to covering target selection, read-only preview, published-head verification, and extension-only `--push`. Update the [model-profile examples](/home/buckleyrobinson/.t3/worktrees/buck-workflow-pi/t3-bd06f747-86edf017a643b3e9/docs/howto/configure-buck-model-profiles.md:13): bare `/b-commit` and `/b-save` bypass the interactive picker. No source or phase edits, saves, commits, or real remote actions.
