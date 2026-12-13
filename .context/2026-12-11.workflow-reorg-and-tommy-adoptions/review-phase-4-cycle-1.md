---
status: completed
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
review_cycle: 1
---

# Phase 4 review cycle 1

Needs work for phase-4-manifest-and-extras-installer.md; baseline 4a309697555f9e3b4ba90aeefc1a5c41620ec818.

Independent spec and standards review found four in-plan defects: invalid prompt path prefixes pass parity, shipped Codex lens files can be missing, opt-in verification skips missing expected extras payloads, and direct uses edges are incomplete. See [the exact iterate artifact](iterate-phase-4-manifest-and-extras-installer.md), revision 07ba88d6-8bdd-4e97-9f2f-c978925dcba9. Out of plan: pre-existing bundled storage-runtime divergence.

Documentation and how-to impact: taxonomy/discovery conventions and CLI extra preview/install/verify. No docs stage before a current passing review.

Independent gates on these same bytes: Bun 1.4.5; 280 focused tests passed, 1 skipped; full suite (1709 + 62 + 102 and SQLite smoke) passed; required guardrails passed at 85.2% against 84%; isolated installs verified 309 core links, 11 opted-in links and the packed distribution. Green gates do not override these reproduced defects.

Implementation fingerprint a030aae14cceba1843fa8667b567761f8293f8bfc2b929aad91211857efea96b:

```text
M 100644 b7edfa4160475c304d890c6900518a9816372c5b package.json
M 100644 6c6eafded0aba49dd889877ef0e77cb8100017fd scripts/codex-plugin.test.ts
M 100644 0d915c587afa458b14fbe590eeafb761d7ebc9c7 scripts/install.test.ts
M 100755 b7f3ff3842f555cb088679db5905115be57d1c8a scripts/install.ts
A 100644 8bafd981291ca751579150a601ecf66cf4888f1a scripts/manifest.test.ts
A 100644 60318a04c4f65cc0f197396010234560ef2976ae skills/manifest.json
M 100644 27619a2733a844c408d29f32b697613cb9ce160e tsconfig.json
```
