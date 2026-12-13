---
status: completed
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
review_cycle: 3
---

# Phase 3 second repair re-review

Slice: phase-3-consolidate-skill-clusters.md. Baseline: ebd946921636ff4c0c7f0c8362501fb7551f0e9b. Implementation SHA-256: d58a96f51f339bf505f95efbdbb079b80b78fbbd3e619c2a95b7901501376b0d (246 paths).

Verdict: needs work. 2/3 iterations consumed; 0/2 guardrails-fix dispatches. Next edge: build-hard (third/final review iteration), because repo-files and PR evidence boundaries are safety-sensitive. In-plan iterate: iterate-phase-3-cycle-3.md.

Independent reviewer: [Phase 3 second repair re-review](t3-thread://v2/821ce87d-5028-471d-ba3d-1dbfc43465a6/thread:delegated-task:command%3Amcp%3Aa2a23e0d-a973-445a-afe9-7dacf717e3e1%3Adelegate-task%3Aworkflow-reorg-phase3-review3-d58a96f). Verified exact 246 rows; 134 focused and 52 analyzer checks passed, but independently reproduced repo-files publication failure. Supervisor re-read named paths and independently retained actual failed full suite and guardrails in d77231aa-65dd-4bae-a44f-1b0a4a363a39; Lizard callback at 275–347 scored 15. Installer passed. No acceptance threshold or test weakened.

### R1. Allow byte-exact stamped cross-branch projections without accepting a dirty edit
- **Severity**: P1
- **Problem**: Allow byte-exact stamped cross-branch projections without accepting a dirty edit — skills/_shared/storage/file-store.ts:551; skills/_shared/scripts/storage-publication.test.ts:124
- **Fix**: Use exact current owner, stamp, immutable manifest record, and matching editable hash under the storage lock to recognize already-persisted bytes; keep predecessor CAS and reject unstamped, changed, corrupt or wrong-scope bytes. Preserve both existing tests.

### R2. Keep historical and current merge-base pins independently addressable at one SHA pair
- **Severity**: P2
- **Problem**: Keep historical and current merge-base pins independently addressable at one SHA pair — skills/code-review/scripts/pr-context.ts:282,375
- **Fix**: Use a version-qualified storage identity for current captures; list and restore old/new exactly with explicit disambiguation when ambiguous. Do not regenerate or overwrite existing pin bytes.

### R3. Enforce evidence-only restore on the actual submission path
- **Severity**: P2
- **Problem**: Enforce evidence-only restore on the actual submission path — skills/code-review/scripts/pr-context.ts:859; skills/code-review/scripts/submit-review.ts:80
- **Fix**: Do not infer posting eligibility merely from pin version; use verifiable fresh capture/source proof, anchored to canonical checkout and exact pinned diff/context, or fail closed before payload/network. Preserve offline dry-run for evidenced fixtures.

### R4. Pass the existing complexity gate without narrowing legacy pin tests
- **Severity**: P2
- **Problem**: Pass the existing complexity gate without narrowing legacy pin tests — skills/code-review/scripts/pr-context.test.ts:275-347
- **Fix**: Separate legacy mismatch, missing object and exact restore assertions, keeping every case. Targeted lizard over the entire changed test file must return no CCN >10.

Docs/how-to: restore is evidence-only; link a portable review, feedback-to-plan, and tracker workflow guide after review. Out of plan: pre-existing curated Codex bundle is not all canonical skills.

## Manifest

```text
M 100644 009d923cede490e775038a114c7de2c044f88ed7 AGENTS.md
M 100644 d7eeaa8837624e60ec19e64bf0573eba7a9bc45c GLOBAL_OR_PROJECT-AGENTS.md
M 100644 47ee845877175fc647d93fed87cd356631e60634 README.md
M 100644 79194e1147f8349d876049b0cea7e50de71f4c50 agent-install_instructions.md
D 120000 21c4d054085726fc046b31ab94efe9598307715c commands/adversarial-review.md
A 120000 4543556d7641b3845908dbf2358b00b661e99da1 commands/b-backlog.md
D 120000 f791f5d6b1f6e940b1715de0170427786fd9beb4 commands/b-plan-update.md
D 120000 6ff956eaeddc52139266cee4988e4e8b7add6745 commands/b-pr-review-2-issues.md
D 120000 2521ca19bc45b77c09bc9ed391700429f578d02a commands/code-review-universal.md
M 100644 8bc8503a582dfba89e98a7fe9ce48e9004dbd5d8 docs/agents/issue-tracker.md
M 100644 2ab919e924cde04e9ad3df8bce92912fc8af60e5 docs/agents/triage-labels.md
M 100644 0703368145f19676fd4942e6e51afc7bdfd84767 docs/buck-workflow.md
M 100644 15df4fde5105b6d843728fc90f71ebcfac39ca5b docs/extension-loading.md
M 100644 3c9667303a1301e5c2c2446e3a2d3d04408c2907 docs/howto/restore-pinned-pr-evidence.md
M 100644 a04f03202923addbbd36279374c0da7d557d3094 docs/oh-my-pi.md
M 100644 9d7e2dea21a3588f3dfb148109bda106d8ed0b17 extensions/code-review-iteration/__tests__/wire.test.ts
M 100644 2f56b62976bf1c66d51f82ca9d8b080932308ea4 extensions/code-review-iteration/index.ts
M 100644 6b5e8a9ab6f5f8d58b2ba0ae2538d86738467e9e extensions/fix-pr-feedback/__tests__/index.test.ts
M 100644 80ed1a2c512a1b9b12fdb6be6b32f99e6c56c811 plugins/buck-workflow/skills/_shared/SKILL.md
A 100644 a02ffee09211a4d77152f26db879bc5d1429c960 plugins/buck-workflow/skills/_shared/planning-handoffs.md
M 100644 e09c5c40ebcbdd77753f24e38079adfc50697156 plugins/buck-workflow/skills/_shared/scripts/workflow-state.test.ts
M 100644 7c891907c1a1b1706afea59b0d398c99a8452c72 plugins/buck-workflow/skills/_shared/scripts/workflow-state.ts
M 100644 ce273d38bec133be571ccfe0abc6cf48d54adb07 plugins/buck-workflow/skills/_shared/storage/file-store.ts
D 100644 8a191e2de00034fedc7132717ac828d053869efc plugins/buck-workflow/skills/adversarial-review/SKILL.md
A 100644 f507d8406f510d3fc267eb6f63891e7d74d64e08 plugins/buck-workflow/skills/b-backlog/SKILL.md
A 100644 d3242226cdfabb925b62d18d801a15d11e70ed07 plugins/buck-workflow/skills/b-backlog/references/tracker-handoff.md
A 100644 325a0f0ad62441406bd69ca482f65d694928e3cc plugins/buck-workflow/skills/b-backlog/scripts/tracker-attempt.test.ts
A 100755 e9980fdfc6437012228d0869ad909f3521a3556d plugins/buck-workflow/skills/b-backlog/scripts/tracker-attempt.ts
M 100644 8619110b4e0bdb9b5dde4be7affda771bb324eaf plugins/buck-workflow/skills/b-grill/SKILL.md
M 100644 7d50846978e988d4882453ce1c7097fc22c00f76 plugins/buck-workflow/skills/b-plan/SKILL.md
A 100644 105d892e58b7a9f3d82905a298d618097624c49b plugins/buck-workflow/skills/b-plan/references/revise-plan.md
D 100644 4caf97b6652396b1049faf661c08ec7b400c5cc4 plugins/buck-workflow/skills/b-pr-review-2-issues/SKILL.md
M 100644 5be14ecef9257bf04a3362f6a81a57cfe88be400 plugins/buck-workflow/skills/b-review/SKILL.md
D 100644 5c103de38c0a4486c0f644680859c07a449bb88f plugins/buck-workflow/skills/code-review-universal/SKILL.md
D 100644 9efd227e69ea93ce3b8ca69baf74e88aaacae0d3 plugins/buck-workflow/skills/code-review-universal/assets/pr-review-template.md
D 100644 c7963333f628ad3de03384dc64bb26ac96a06b99 plugins/buck-workflow/skills/code-review-universal/assets/review-checklist.md
D 100644 f7e13570165e762238ff976a949b6499071b87fa plugins/buck-workflow/skills/code-review-universal/reference/angular.md
D 100644 abde68ce48f0311aba93123851e20444afa3ad5e plugins/buck-workflow/skills/code-review-universal/reference/architecture-review-guide.md
D 100644 5ef026f764898817ba26622ae4aa48a514232f40 plugins/buck-workflow/skills/code-review-universal/reference/c.md
D 100644 97b3d3c5937879d9702f881a49fd0d314b6039bc plugins/buck-workflow/skills/code-review-universal/reference/code-quality-universal.md
D 100644 8c6b9cdb190e2df5002d1d94ce67d5e3aaa6431b plugins/buck-workflow/skills/code-review-universal/reference/code-review-best-practices.md
D 100644 6e3b9e187335fbdfeb8de6b94adc9a95d7ecb704 plugins/buck-workflow/skills/code-review-universal/reference/common-bugs-checklist.md
D 100644 452b9dbbcdfe3f7f727b54726e9719748b465ef7 plugins/buck-workflow/skills/code-review-universal/reference/cpp.md
D 100644 bebb89bb9959ccf457dd3edc720b6dc53e6940d1 plugins/buck-workflow/skills/code-review-universal/reference/cross-cutting/async-concurrency-patterns.md
D 100644 521924e3e28f8900cd9c48aaa9a32e9b74fd64d2 plugins/buck-workflow/skills/code-review-universal/reference/cross-cutting/error-handling-principles.md
D 100644 53c09de123159ac706728efbe0d5b4a1f80c43ca plugins/buck-workflow/skills/code-review-universal/reference/cross-cutting/n-plus-one-queries.md
D 100644 e4d405a02f1ca1f399e6ad159c55e731179df5ed plugins/buck-workflow/skills/code-review-universal/reference/cross-cutting/sql-injection-prevention.md
D 100644 f5b48bb34260402037837bc919e024a0b4ada585 plugins/buck-workflow/skills/code-review-universal/reference/cross-cutting/xss-prevention.md
D 100644 1e0439307b21f37e1c2d863175b47b67531bb069 plugins/buck-workflow/skills/code-review-universal/reference/csharp.md
D 100644 782c5d99691eea508120364f209b53ed0ceccf9f plugins/buck-workflow/skills/code-review-universal/reference/css-less-sass.md
D 100644 55b8109f565b3984648b400e9e3a432872569335 plugins/buck-workflow/skills/code-review-universal/reference/django.md
D 100644 daadab7d46ba57422d9d468d227011b141b877c2 plugins/buck-workflow/skills/code-review-universal/reference/fastapi.md
D 100644 640ff07c1acf1c98cea7209f5aaa6c5d2b307e44 plugins/buck-workflow/skills/code-review-universal/reference/go.md
D 100644 d56024ace7b44fa279d9935837c458b8e48f8cd2 plugins/buck-workflow/skills/code-review-universal/reference/java.md
D 100644 da50c1a4c69405d07ec0f4345ce4e1bfa409742a plugins/buck-workflow/skills/code-review-universal/reference/java8.md
D 100644 428b05a8a3c3b31eecd6c682fc0e61e309269f45 plugins/buck-workflow/skills/code-review-universal/reference/kotlin.md
D 100644 04ba6c0697d331fc3cede8a0bc34052b73584a21 plugins/buck-workflow/skills/code-review-universal/reference/nestjs.md
D 100644 58aebee99bbb6452ee81e6ae6a42337ba27b4dd4 plugins/buck-workflow/skills/code-review-universal/reference/performance-review-guide.md
D 100644 2f0c702a46c96a25fc606847e6ed3a6fe3f9ef1e plugins/buck-workflow/skills/code-review-universal/reference/php.md
D 100644 7aa583003b593043dd41e36e77022fd226935dac plugins/buck-workflow/skills/code-review-universal/reference/python.md
D 100644 db3ffeec511402411ef81e2e43191babd8ec553d plugins/buck-workflow/skills/code-review-universal/reference/qt.md
D 100644 1cce2fc680ce43077dd5304534d5891e7e211d2f plugins/buck-workflow/skills/code-review-universal/reference/react.md
D 100644 79bcc31c79597994fb5df4651fb2adbe1125e963 plugins/buck-workflow/skills/code-review-universal/reference/ruby.md
D 100644 34ce5defec202aa4c918c9726ad0c6d5c1410657 plugins/buck-workflow/skills/code-review-universal/reference/rust.md
D 100644 d2ab45f1ca8aeaa9b1eec4617396c06821d0e69a plugins/buck-workflow/skills/code-review-universal/reference/security-review-guide.md
D 100644 8993d677329dc2481224b689e61b1366777e7faf plugins/buck-workflow/skills/code-review-universal/reference/svelte.md
D 100644 651eeac8c945dc8b04af8fa748661b3bc15158d0 plugins/buck-workflow/skills/code-review-universal/reference/swift.md
D 100644 9a2750441ae4cec4e2415f6669969da43db077c9 plugins/buck-workflow/skills/code-review-universal/reference/typescript.md
D 100644 cbd9165d320c48e4eba3fd0898b9fc8942edb011 plugins/buck-workflow/skills/code-review-universal/reference/vue.md
D 100644 1e0855efa5bb69e443d839a344c53d0d4c348f31 plugins/buck-workflow/skills/code-review-universal/reference/zig.md
D 100644 3bbe7b6f921890134bd22373cfdd89e91d5e788f plugins/buck-workflow/skills/code-review-universal/scripts/.gitignore
D 100755 493fc8abf69fa63aca580918803762ff278e591c plugins/buck-workflow/skills/code-review-universal/scripts/pr-analyzer.py
D 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 plugins/buck-workflow/skills/code-review-universal/scripts/test_pr_analyzer.py
A 100644 d41b36583fdf8b51a12fd7ea2eb4a1021b62b23a plugins/buck-workflow/skills/code-review/SKILL.md
A 100644 b77ba16086389fc1e5e7abd017c23e077250dc15 plugins/buck-workflow/skills/code-review/assets/pr-review-template.md
A 100644 c7963333f628ad3de03384dc64bb26ac96a06b99 plugins/buck-workflow/skills/code-review/assets/review-checklist.md
A 100644 8f4c11161f7812599bd0b7698c1c4cd99cb7576c plugins/buck-workflow/skills/code-review/references/adversarial.md
A 100644 f7e13570165e762238ff976a949b6499071b87fa plugins/buck-workflow/skills/code-review/references/angular.md
A 100644 abde68ce48f0311aba93123851e20444afa3ad5e plugins/buck-workflow/skills/code-review/references/architecture-review-guide.md
A 100644 5ef026f764898817ba26622ae4aa48a514232f40 plugins/buck-workflow/skills/code-review/references/c.md
A 100644 97b3d3c5937879d9702f881a49fd0d314b6039bc plugins/buck-workflow/skills/code-review/references/code-quality-universal.md
A 100644 8c6b9cdb190e2df5002d1d94ce67d5e3aaa6431b plugins/buck-workflow/skills/code-review/references/code-review-best-practices.md
A 100644 6e3b9e187335fbdfeb8de6b94adc9a95d7ecb704 plugins/buck-workflow/skills/code-review/references/common-bugs-checklist.md
A 100644 452b9dbbcdfe3f7f727b54726e9719748b465ef7 plugins/buck-workflow/skills/code-review/references/cpp.md
A 100644 bebb89bb9959ccf457dd3edc720b6dc53e6940d1 plugins/buck-workflow/skills/code-review/references/cross-cutting/async-concurrency-patterns.md
A 100644 521924e3e28f8900cd9c48aaa9a32e9b74fd64d2 plugins/buck-workflow/skills/code-review/references/cross-cutting/error-handling-principles.md
A 100644 53c09de123159ac706728efbe0d5b4a1f80c43ca plugins/buck-workflow/skills/code-review/references/cross-cutting/n-plus-one-queries.md
A 100644 e4d405a02f1ca1f399e6ad159c55e731179df5ed plugins/buck-workflow/skills/code-review/references/cross-cutting/sql-injection-prevention.md
A 100644 f5b48bb34260402037837bc919e024a0b4ada585 plugins/buck-workflow/skills/code-review/references/cross-cutting/xss-prevention.md
A 100644 1e0439307b21f37e1c2d863175b47b67531bb069 plugins/buck-workflow/skills/code-review/references/csharp.md
A 100644 782c5d99691eea508120364f209b53ed0ceccf9f plugins/buck-workflow/skills/code-review/references/css-less-sass.md
A 100644 55b8109f565b3984648b400e9e3a432872569335 plugins/buck-workflow/skills/code-review/references/django.md
A 100644 daadab7d46ba57422d9d468d227011b141b877c2 plugins/buck-workflow/skills/code-review/references/fastapi.md
A 100644 640ff07c1acf1c98cea7209f5aaa6c5d2b307e44 plugins/buck-workflow/skills/code-review/references/go.md
A 100644 d56024ace7b44fa279d9935837c458b8e48f8cd2 plugins/buck-workflow/skills/code-review/references/java.md
A 100644 da50c1a4c69405d07ec0f4345ce4e1bfa409742a plugins/buck-workflow/skills/code-review/references/java8.md
A 100644 428b05a8a3c3b31eecd6c682fc0e61e309269f45 plugins/buck-workflow/skills/code-review/references/kotlin.md
A 100644 04ba6c0697d331fc3cede8a0bc34052b73584a21 plugins/buck-workflow/skills/code-review/references/nestjs.md
A 100644 58aebee99bbb6452ee81e6ae6a42337ba27b4dd4 plugins/buck-workflow/skills/code-review/references/performance-review-guide.md
A 100644 2f0c702a46c96a25fc606847e6ed3a6fe3f9ef1e plugins/buck-workflow/skills/code-review/references/php.md
A 100644 7aa583003b593043dd41e36e77022fd226935dac plugins/buck-workflow/skills/code-review/references/python.md
A 100644 db3ffeec511402411ef81e2e43191babd8ec553d plugins/buck-workflow/skills/code-review/references/qt.md
A 100644 1cce2fc680ce43077dd5304534d5891e7e211d2f plugins/buck-workflow/skills/code-review/references/react.md
A 100644 83cee7fc1e099c096afd451c1619c1a103efec62 plugins/buck-workflow/skills/code-review/references/release.md
A 100644 79bcc31c79597994fb5df4651fb2adbe1125e963 plugins/buck-workflow/skills/code-review/references/ruby.md
A 100644 34ce5defec202aa4c918c9726ad0c6d5c1410657 plugins/buck-workflow/skills/code-review/references/rust.md
A 100644 d2ab45f1ca8aeaa9b1eec4617396c06821d0e69a plugins/buck-workflow/skills/code-review/references/security-review-guide.md
A 100644 8993d677329dc2481224b689e61b1366777e7faf plugins/buck-workflow/skills/code-review/references/svelte.md
A 100644 651eeac8c945dc8b04af8fa748661b3bc15158d0 plugins/buck-workflow/skills/code-review/references/swift.md
A 100644 9a2750441ae4cec4e2415f6669969da43db077c9 plugins/buck-workflow/skills/code-review/references/typescript.md
A 100644 273d90002da408d74e719115bf0453e0672c6470 plugins/buck-workflow/skills/code-review/references/universal.md
A 100644 cbd9165d320c48e4eba3fd0898b9fc8942edb011 plugins/buck-workflow/skills/code-review/references/vue.md
A 100644 1e0855efa5bb69e443d839a344c53d0d4c348f31 plugins/buck-workflow/skills/code-review/references/zig.md
A 100644 3bbe7b6f921890134bd22373cfdd89e91d5e788f plugins/buck-workflow/skills/code-review/scripts/.gitignore
A 100755 c299914ae9431533711d0c94de432f830801af68 plugins/buck-workflow/skills/code-review/scripts/pr-analyzer.py
A 100644 569720df9286ba0e19129978ccfc6746c63c2eed plugins/buck-workflow/skills/code-review/scripts/pr-context.test.ts
A 100755 0f937efcc4ff3d81a24b7af8111677e6293d6d0b plugins/buck-workflow/skills/code-review/scripts/pr-context.ts
A 100644 eedebf09e017804dac610d296c55059a24529829 plugins/buck-workflow/skills/code-review/scripts/pr-ref.test.ts
A 100644 df62c1030f17b5d3ff11f5d2de2e87997a6b1675 plugins/buck-workflow/skills/code-review/scripts/pr-ref.ts
A 100644 5448346d611fa355fd8150d969ab18b22784e727 plugins/buck-workflow/skills/code-review/scripts/submit-review.test.ts
A 100755 6da8dcddc1d9597dfb109679140306c457c9caa6 plugins/buck-workflow/skills/code-review/scripts/submit-review.ts
A 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 plugins/buck-workflow/skills/code-review/scripts/test_pr_analyzer.py
M 100644 a4a506e4a7432c14bc3421b9d8cb40667d08c93b plugins/buck-workflow/skills/fix-pr/SKILL.md
A 100644 dbdeaa16fdea3c109693172a47f12621bacbc7c4 plugins/buck-workflow/skills/fix-pr/references/plan-from-feedback.md
M 100644 45e48615586d123162dafb2ea0ffaa02a084fa30 plugins/buck-workflow/skills/fix-pr/scripts/fetch-feedback.test.ts
M 100755 f4ede9b23059034ee1e8d3e2e4f04104dd59dcd2 plugins/buck-workflow/skills/fix-pr/scripts/fetch-feedback.ts
D 100644 20f7c923bd625c0b016cfc78427e8641e653dd4b prompts/adversarial-review.md
A 100644 1d1aac15f4cc12eb3cb44cf3f48395360fced531 prompts/b-backlog.md
D 100644 7423b0551da9ecc3fd11ff4285c0e3fce5bd0a66 prompts/b-plan-update.md
M 100644 fb0fc0ae33c8c852c3b4dccede04b39470a2bad7 prompts/b-plan.md
D 100644 4504cd3d7a13d1dd1987739f6326dd558ce3376c prompts/b-pr-review-2-issues.md
D 100644 d911cda9492970fadd83c874cde484ceebaee768 prompts/code-review-universal.md
M 100644 48c1c8de7ab19f0edcba113da4249a81d3784c26 prompts/code-review.md
M 100644 dc0592f70841e6c348efdc95fab77876a8bff515 scripts/codex-plugin.test.ts
M 100644 80ed1a2c512a1b9b12fdb6be6b32f99e6c56c811 skills/_shared/SKILL.md
A 100644 a02ffee09211a4d77152f26db879bc5d1429c960 skills/_shared/planning-handoffs.md
M 100644 e09c5c40ebcbdd77753f24e38079adfc50697156 skills/_shared/scripts/workflow-state.test.ts
M 100644 7c891907c1a1b1706afea59b0d398c99a8452c72 skills/_shared/scripts/workflow-state.ts
M 100644 ce273d38bec133be571ccfe0abc6cf48d54adb07 skills/_shared/storage/file-store.ts
D 100644 8a191e2de00034fedc7132717ac828d053869efc skills/adversarial-review/SKILL.md
M 100644 f507d8406f510d3fc267eb6f63891e7d74d64e08 skills/b-backlog/SKILL.md
A 100644 d3242226cdfabb925b62d18d801a15d11e70ed07 skills/b-backlog/references/tracker-handoff.md
A 100644 325a0f0ad62441406bd69ca482f65d694928e3cc skills/b-backlog/scripts/tracker-attempt.test.ts
A 100755 e9980fdfc6437012228d0869ad909f3521a3556d skills/b-backlog/scripts/tracker-attempt.ts
M 100644 43ba7337ec30d18abe3970bb6fc758c1a3d72fda skills/b-eval-upstream-prs/SKILL.md
M 100644 d80604d39b1342fa284972c88f0e36a92652e0cd skills/b-full-orchestration/SKILL.md
M 100644 9340fef0285e98ebdbf298f51976e4052c20b6d9 skills/b-full-orchestration/references/stage-map.md
M 100644 8619110b4e0bdb9b5dde4be7affda771bb324eaf skills/b-grill/SKILL.md
M 100644 61e1463adefa2f080a6151df0709cea8e8f0bcaa skills/b-init-tracker/SKILL.md
D 100644 d3719a8ec91be2273ca0f912a9b7395bf41ff3b5 skills/b-issue-create/SKILL.md
D 100644 c2588173c95fa8535c33a24d1d2d83f262b30ba9 skills/b-plan-update/SKILL.md
M 100644 7d50846978e988d4882453ce1c7097fc22c00f76 skills/b-plan/SKILL.md
A 100644 105d892e58b7a9f3d82905a298d618097624c49b skills/b-plan/references/revise-plan.md
D 100644 4caf97b6652396b1049faf661c08ec7b400c5cc4 skills/b-pr-review-2-issues/SKILL.md
M 100644 5be14ecef9257bf04a3362f6a81a57cfe88be400 skills/b-review/SKILL.md
M 100644 ebc10328a9603ca5cbe280c5e1fe2bd527c1a6be skills/b-triage/SKILL.md
D 100644 5c103de38c0a4486c0f644680859c07a449bb88f skills/code-review-universal/SKILL.md
D 100644 9efd227e69ea93ce3b8ca69baf74e88aaacae0d3 skills/code-review-universal/assets/pr-review-template.md
D 100644 c7963333f628ad3de03384dc64bb26ac96a06b99 skills/code-review-universal/assets/review-checklist.md
D 100644 f7e13570165e762238ff976a949b6499071b87fa skills/code-review-universal/reference/angular.md
D 100644 abde68ce48f0311aba93123851e20444afa3ad5e skills/code-review-universal/reference/architecture-review-guide.md
D 100644 5ef026f764898817ba26622ae4aa48a514232f40 skills/code-review-universal/reference/c.md
D 100644 97b3d3c5937879d9702f881a49fd0d314b6039bc skills/code-review-universal/reference/code-quality-universal.md
D 100644 8c6b9cdb190e2df5002d1d94ce67d5e3aaa6431b skills/code-review-universal/reference/code-review-best-practices.md
D 100644 6e3b9e187335fbdfeb8de6b94adc9a95d7ecb704 skills/code-review-universal/reference/common-bugs-checklist.md
D 100644 452b9dbbcdfe3f7f727b54726e9719748b465ef7 skills/code-review-universal/reference/cpp.md
D 100644 bebb89bb9959ccf457dd3edc720b6dc53e6940d1 skills/code-review-universal/reference/cross-cutting/async-concurrency-patterns.md
D 100644 521924e3e28f8900cd9c48aaa9a32e9b74fd64d2 skills/code-review-universal/reference/cross-cutting/error-handling-principles.md
D 100644 53c09de123159ac706728efbe0d5b4a1f80c43ca skills/code-review-universal/reference/cross-cutting/n-plus-one-queries.md
D 100644 e4d405a02f1ca1f399e6ad159c55e731179df5ed skills/code-review-universal/reference/cross-cutting/sql-injection-prevention.md
D 100644 f5b48bb34260402037837bc919e024a0b4ada585 skills/code-review-universal/reference/cross-cutting/xss-prevention.md
D 100644 1e0439307b21f37e1c2d863175b47b67531bb069 skills/code-review-universal/reference/csharp.md
D 100644 782c5d99691eea508120364f209b53ed0ceccf9f skills/code-review-universal/reference/css-less-sass.md
D 100644 55b8109f565b3984648b400e9e3a432872569335 skills/code-review-universal/reference/django.md
D 100644 daadab7d46ba57422d9d468d227011b141b877c2 skills/code-review-universal/reference/fastapi.md
D 100644 640ff07c1acf1c98cea7209f5aaa6c5d2b307e44 skills/code-review-universal/reference/go.md
D 100644 d56024ace7b44fa279d9935837c458b8e48f8cd2 skills/code-review-universal/reference/java.md
D 100644 da50c1a4c69405d07ec0f4345ce4e1bfa409742a skills/code-review-universal/reference/java8.md
D 100644 428b05a8a3c3b31eecd6c682fc0e61e309269f45 skills/code-review-universal/reference/kotlin.md
D 100644 04ba6c0697d331fc3cede8a0bc34052b73584a21 skills/code-review-universal/reference/nestjs.md
D 100644 58aebee99bbb6452ee81e6ae6a42337ba27b4dd4 skills/code-review-universal/reference/performance-review-guide.md
D 100644 2f0c702a46c96a25fc606847e6ed3a6fe3f9ef1e skills/code-review-universal/reference/php.md
D 100644 7aa583003b593043dd41e36e77022fd226935dac skills/code-review-universal/reference/python.md
D 100644 db3ffeec511402411ef81e2e43191babd8ec553d skills/code-review-universal/reference/qt.md
D 100644 1cce2fc680ce43077dd5304534d5891e7e211d2f skills/code-review-universal/reference/react.md
D 100644 79bcc31c79597994fb5df4651fb2adbe1125e963 skills/code-review-universal/reference/ruby.md
D 100644 34ce5defec202aa4c918c9726ad0c6d5c1410657 skills/code-review-universal/reference/rust.md
D 100644 d2ab45f1ca8aeaa9b1eec4617396c06821d0e69a skills/code-review-universal/reference/security-review-guide.md
D 100644 8993d677329dc2481224b689e61b1366777e7faf skills/code-review-universal/reference/svelte.md
D 100644 651eeac8c945dc8b04af8fa748661b3bc15158d0 skills/code-review-universal/reference/swift.md
D 100644 9a2750441ae4cec4e2415f6669969da43db077c9 skills/code-review-universal/reference/typescript.md
D 100644 cbd9165d320c48e4eba3fd0898b9fc8942edb011 skills/code-review-universal/reference/vue.md
D 100644 1e0855efa5bb69e443d839a344c53d0d4c348f31 skills/code-review-universal/reference/zig.md
D 100644 3bbe7b6f921890134bd22373cfdd89e91d5e788f skills/code-review-universal/scripts/.gitignore
D 100755 c299914ae9431533711d0c94de432f830801af68 skills/code-review-universal/scripts/pr-analyzer.py
D 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 skills/code-review-universal/scripts/test_pr_analyzer.py
M 100644 d41b36583fdf8b51a12fd7ea2eb4a1021b62b23a skills/code-review/SKILL.md
A 100644 b77ba16086389fc1e5e7abd017c23e077250dc15 skills/code-review/assets/pr-review-template.md
A 100644 c7963333f628ad3de03384dc64bb26ac96a06b99 skills/code-review/assets/review-checklist.md
A 100644 8f4c11161f7812599bd0b7698c1c4cd99cb7576c skills/code-review/references/adversarial.md
A 100644 f7e13570165e762238ff976a949b6499071b87fa skills/code-review/references/angular.md
A 100644 abde68ce48f0311aba93123851e20444afa3ad5e skills/code-review/references/architecture-review-guide.md
A 100644 5ef026f764898817ba26622ae4aa48a514232f40 skills/code-review/references/c.md
A 100644 97b3d3c5937879d9702f881a49fd0d314b6039bc skills/code-review/references/code-quality-universal.md
A 100644 8c6b9cdb190e2df5002d1d94ce67d5e3aaa6431b skills/code-review/references/code-review-best-practices.md
A 100644 6e3b9e187335fbdfeb8de6b94adc9a95d7ecb704 skills/code-review/references/common-bugs-checklist.md
A 100644 452b9dbbcdfe3f7f727b54726e9719748b465ef7 skills/code-review/references/cpp.md
A 100644 bebb89bb9959ccf457dd3edc720b6dc53e6940d1 skills/code-review/references/cross-cutting/async-concurrency-patterns.md
A 100644 521924e3e28f8900cd9c48aaa9a32e9b74fd64d2 skills/code-review/references/cross-cutting/error-handling-principles.md
A 100644 53c09de123159ac706728efbe0d5b4a1f80c43ca skills/code-review/references/cross-cutting/n-plus-one-queries.md
A 100644 e4d405a02f1ca1f399e6ad159c55e731179df5ed skills/code-review/references/cross-cutting/sql-injection-prevention.md
A 100644 f5b48bb34260402037837bc919e024a0b4ada585 skills/code-review/references/cross-cutting/xss-prevention.md
A 100644 1e0439307b21f37e1c2d863175b47b67531bb069 skills/code-review/references/csharp.md
A 100644 782c5d99691eea508120364f209b53ed0ceccf9f skills/code-review/references/css-less-sass.md
A 100644 55b8109f565b3984648b400e9e3a432872569335 skills/code-review/references/django.md
A 100644 daadab7d46ba57422d9d468d227011b141b877c2 skills/code-review/references/fastapi.md
A 100644 640ff07c1acf1c98cea7209f5aaa6c5d2b307e44 skills/code-review/references/go.md
A 100644 d56024ace7b44fa279d9935837c458b8e48f8cd2 skills/code-review/references/java.md
A 100644 da50c1a4c69405d07ec0f4345ce4e1bfa409742a skills/code-review/references/java8.md
A 100644 428b05a8a3c3b31eecd6c682fc0e61e309269f45 skills/code-review/references/kotlin.md
A 100644 04ba6c0697d331fc3cede8a0bc34052b73584a21 skills/code-review/references/nestjs.md
A 100644 58aebee99bbb6452ee81e6ae6a42337ba27b4dd4 skills/code-review/references/performance-review-guide.md
A 100644 2f0c702a46c96a25fc606847e6ed3a6fe3f9ef1e skills/code-review/references/php.md
A 100644 7aa583003b593043dd41e36e77022fd226935dac skills/code-review/references/python.md
A 100644 db3ffeec511402411ef81e2e43191babd8ec553d skills/code-review/references/qt.md
A 100644 1cce2fc680ce43077dd5304534d5891e7e211d2f skills/code-review/references/react.md
A 100644 83cee7fc1e099c096afd451c1619c1a103efec62 skills/code-review/references/release.md
A 100644 79bcc31c79597994fb5df4651fb2adbe1125e963 skills/code-review/references/ruby.md
A 100644 34ce5defec202aa4c918c9726ad0c6d5c1410657 skills/code-review/references/rust.md
A 100644 d2ab45f1ca8aeaa9b1eec4617396c06821d0e69a skills/code-review/references/security-review-guide.md
A 100644 8993d677329dc2481224b689e61b1366777e7faf skills/code-review/references/svelte.md
A 100644 651eeac8c945dc8b04af8fa748661b3bc15158d0 skills/code-review/references/swift.md
A 100644 9a2750441ae4cec4e2415f6669969da43db077c9 skills/code-review/references/typescript.md
A 100644 273d90002da408d74e719115bf0453e0672c6470 skills/code-review/references/universal.md
A 100644 cbd9165d320c48e4eba3fd0898b9fc8942edb011 skills/code-review/references/vue.md
A 100644 1e0855efa5bb69e443d839a344c53d0d4c348f31 skills/code-review/references/zig.md
A 100644 3bbe7b6f921890134bd22373cfdd89e91d5e788f skills/code-review/scripts/.gitignore
A 100755 c299914ae9431533711d0c94de432f830801af68 skills/code-review/scripts/pr-analyzer.py
M 100644 569720df9286ba0e19129978ccfc6746c63c2eed skills/code-review/scripts/pr-context.test.ts
M 100755 0f937efcc4ff3d81a24b7af8111677e6293d6d0b skills/code-review/scripts/pr-context.ts
M 100755 6da8dcddc1d9597dfb109679140306c457c9caa6 skills/code-review/scripts/submit-review.ts
A 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 skills/code-review/scripts/test_pr_analyzer.py
M 100644 a4a506e4a7432c14bc3421b9d8cb40667d08c93b skills/fix-pr/SKILL.md
A 100644 dbdeaa16fdea3c109693172a47f12621bacbc7c4 skills/fix-pr/references/plan-from-feedback.md
M 100644 45e48615586d123162dafb2ea0ffaa02a084fa30 skills/fix-pr/scripts/fetch-feedback.test.ts
M 100755 f4ede9b23059034ee1e8d3e2e4f04104dd59dcd2 skills/fix-pr/scripts/fetch-feedback.ts
```
