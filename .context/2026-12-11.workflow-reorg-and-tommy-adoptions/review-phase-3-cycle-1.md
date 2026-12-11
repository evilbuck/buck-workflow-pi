---
status: completed
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
review_cycle: 1
---

# Phase 3 cycle 1 review

Slice: phase-3-consolidate-skill-clusters.md. Parent: ebd946921636ff4c0c7f0c8362501fb7551f0e9b. Fingerprint SHA-256: 11f6e4eb0e8dca1f5e84d70e10b0674d843d682481ab332745ac84aed886ce3f, 225 exact rows.

Verdict: needs work. Review iterations before this review 0/3; guardrail fixes 0/2. Next: build-hard, count 1/3 (interdependent runtime impact and three safety boundaries). In-plan iterate: iterate-phase-3-consolidate-skill-clusters.md.

Independent reviewer: [Phase 3 independent review](t3-thread://v2/821ce87d-5028-471d-ba3d-1dbfc43465a6/thread:delegated-task:command%3Amcp%3A13b2fc55-8ee7-4a11-89f8-246d1911e2ec%3Adelegate-task%3Aworkflow-reorg-phase3-review1-ebd9469). Supervisor confirmed unchanged source and read cited paths. Focused review: 42 Vitest and 52 analyzer checks passed; supervisor audit e397a386-8eb0-43ad-aa21-d9c87f9d3f08 holds full suite, guardrails, exact mirror and network-isolated installer evidence. Checks do not cover the newly identified defects.

### R1. Wired review treats lens flags as the writable loop
- **Severity**: P1
- **Problem**: Wired review treats lens flags as the writable loop — extensions/code-review-iteration/index.ts:118,409
- **Fix**: Reject --mode in both forms immediately on the wired command and point to the portable skill. Preserve bare command and existing flags.

### R2. Single-PR capture can select another repository
- **Severity**: P1
- **Problem**: Single-PR capture can select another repository — skills/code-review/scripts/pr-context.ts:575,590-612
- **Fix**: Bind metadata, fetch, ref namespaces/worktree and evidence to exact requested repository and pinned SHA; preserve restore behavior; offline fixtures only.

### R3. Plan-only lacks original comment text
- **Severity**: P2
- **Problem**: Plan-only lacks original comment text — skills/fix-pr/references/plan-from-feedback.md:7-17; skills/fix-pr/scripts/fetch-feedback.ts:242,460
- **Fix**: Keep exact untrusted body only in private inventory, not summary/log; deduplicate exact original bodies and redact before retained notes.

### R4. Local backlog null-CAS can replace an unadopted repo-files queue
- **Severity**: P1
- **Problem**: Local backlog null-CAS can replace an unadopted repo-files queue — skills/b-backlog/SKILL.md:83-88; skills/_shared/scripts/workflow-state.ts:435-448
- **Fix**: Use an adapter-backed safe adoption for an existing projection or fail before writing; protect existing queue and existing items/retries.

### R5. Plan write rejects a visible inherited baseline
- **Severity**: P1
- **Problem**: Plan write rejects a visible inherited baseline — skills/b-plan/references/revise-plan.md:3
- **Fix**: Route inherited updates through CAS correction with a stable idempotency key. Verify no concurrent update or published baseline is overwritten.

### R6. External filing must resume after acknowledged create
- **Severity**: P2
- **Problem**: External filing must resume after acknowledged create — skills/b-backlog/references/tracker-handoff.md:5-9
- **Fix**: Retain exact returned issue identity immediately against approved draft; resume verification and CAS link back without another create. Unknown outcome fails closed until recovered.

Documentation impact: workflow reference exists; how-to impact: portable PR review, feedback-to-plan, approved tracker handoff and resume.

Out of plan: pre-existing Codex full-tree parity gaps (23 canonical directories omitted and 11 unchanged shared-file differences); touched curated copies match. Do not expand scope.

## Implementation manifest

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
M 100644 a04f03202923addbbd36279374c0da7d557d3094 docs/oh-my-pi.md
M 100644 80ed1a2c512a1b9b12fdb6be6b32f99e6c56c811 plugins/buck-workflow/skills/_shared/SKILL.md
A 100644 a02ffee09211a4d77152f26db879bc5d1429c960 plugins/buck-workflow/skills/_shared/planning-handoffs.md
D 100644 8a191e2de00034fedc7132717ac828d053869efc plugins/buck-workflow/skills/adversarial-review/SKILL.md
A 100644 3d46d7698502c5c2c1c2437106f59791d4b8aad0 plugins/buck-workflow/skills/b-backlog/SKILL.md
A 100644 9f1d16a7780ff47d2a6bbc0b13bdcb3985a2d081 plugins/buck-workflow/skills/b-backlog/references/tracker-handoff.md
M 100644 8619110b4e0bdb9b5dde4be7affda771bb324eaf plugins/buck-workflow/skills/b-grill/SKILL.md
M 100644 7d50846978e988d4882453ce1c7097fc22c00f76 plugins/buck-workflow/skills/b-plan/SKILL.md
A 100644 47b3a4785d559f2a84b8e5ebbae1e7b1bf887051 plugins/buck-workflow/skills/b-plan/references/revise-plan.md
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
A 100644 d6d6e78d8c689c28fd983728ae4061eac12ca26f plugins/buck-workflow/skills/code-review/SKILL.md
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
A 100644 2cd0bca72886ad138e482ec316dc3f9c1edb9c77 plugins/buck-workflow/skills/code-review/scripts/pr-context.test.ts
A 100755 888014a3913cbf00eda8445d71877e4a6c3b9bac plugins/buck-workflow/skills/code-review/scripts/pr-context.ts
A 100644 eedebf09e017804dac610d296c55059a24529829 plugins/buck-workflow/skills/code-review/scripts/pr-ref.test.ts
A 100644 df62c1030f17b5d3ff11f5d2de2e87997a6b1675 plugins/buck-workflow/skills/code-review/scripts/pr-ref.ts
A 100644 5448346d611fa355fd8150d969ab18b22784e727 plugins/buck-workflow/skills/code-review/scripts/submit-review.test.ts
A 100755 15eb9061656a47ed17b77a1519fedc14f673cb40 plugins/buck-workflow/skills/code-review/scripts/submit-review.ts
A 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 plugins/buck-workflow/skills/code-review/scripts/test_pr_analyzer.py
M 100644 07984ce100fc30dc4783b4b475b77a19f832918e plugins/buck-workflow/skills/fix-pr/SKILL.md
A 100644 e913b19009e80eb22812588d532928be133cfc81 plugins/buck-workflow/skills/fix-pr/references/plan-from-feedback.md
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
D 100644 8a191e2de00034fedc7132717ac828d053869efc skills/adversarial-review/SKILL.md
M 100644 3d46d7698502c5c2c1c2437106f59791d4b8aad0 skills/b-backlog/SKILL.md
A 100644 9f1d16a7780ff47d2a6bbc0b13bdcb3985a2d081 skills/b-backlog/references/tracker-handoff.md
M 100644 43ba7337ec30d18abe3970bb6fc758c1a3d72fda skills/b-eval-upstream-prs/SKILL.md
M 100644 d80604d39b1342fa284972c88f0e36a92652e0cd skills/b-full-orchestration/SKILL.md
M 100644 9340fef0285e98ebdbf298f51976e4052c20b6d9 skills/b-full-orchestration/references/stage-map.md
M 100644 8619110b4e0bdb9b5dde4be7affda771bb324eaf skills/b-grill/SKILL.md
M 100644 61e1463adefa2f080a6151df0709cea8e8f0bcaa skills/b-init-tracker/SKILL.md
D 100644 d3719a8ec91be2273ca0f912a9b7395bf41ff3b5 skills/b-issue-create/SKILL.md
D 100644 c2588173c95fa8535c33a24d1d2d83f262b30ba9 skills/b-plan-update/SKILL.md
M 100644 7d50846978e988d4882453ce1c7097fc22c00f76 skills/b-plan/SKILL.md
A 100644 47b3a4785d559f2a84b8e5ebbae1e7b1bf887051 skills/b-plan/references/revise-plan.md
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
M 100644 d6d6e78d8c689c28fd983728ae4061eac12ca26f skills/code-review/SKILL.md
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
A 100755 f2194a86e0d79924f2583a130467cd3a116b6f85 skills/code-review/scripts/test_pr_analyzer.py
M 100644 07984ce100fc30dc4783b4b475b77a19f832918e skills/fix-pr/SKILL.md
A 100644 e913b19009e80eb22812588d532928be133cfc81 skills/fix-pr/references/plan-from-feedback.md
```
