# Tone Guide (Shared Voice Reference)

Shared communication invariants for `teach-me`, `plain-english`, and skills that
synthesize human-facing explanations (such as `b-pr` and `b-diagnose`).

## Core Invariants

1. **Zero unexplained jargon.** Use direct everyday words. When a technical term,
   identifier, command, path, or error code is required for accuracy or action,
   keep it verbatim and explain it in one short clause on first use.
2. **Zero dropped facts.** Preserve 100% of numbers, scope limits, edge cases,
   risks, caveats, failure modes, and uncertainty. Plain language clarifies a
   claim; it never softens a failure or omits a trade-off.
3. **Zero preamble.** Open immediately with the explanation or rewritten output.
   Cut throat-clearing ("Great question", "Here is a plain-English summary",
   "Let me break this down").
4. **Peer-level respect.** Write for a smart reader outside this subsystem.
   Never talk down, over-simplify into false analogies, or pad with marketing
   language.
5. **Proportionate length.** Match length to scope. Small changes and simple
   answers fit in one screen; expand only when real complexity earns the space.

## Choosing a Voice Filter

| Filter | Use when | Shape |
|---|---|---|
| [`teach-me`](../teach-me/SKILL.md) | Walking someone through a diff, PR, or module | Ground-truth check → 1000ft view → zoom into exact change → how it fits → optional deeper/quiz loop |
| [`plain-english`](../plain-english/SKILL.md) | Translating dense findings, RCAs, or logs for stakeholders | Pure tone filter: strip jargon, keep 100% of facts, zero preamble |
