---
name: plain-english
description: Pure tone filter that rewrites technical findings, RCAs, logs, or explanations into plain English while keeping 100% of facts, zero preamble, and peer-level respect. Use when translating technical detail for stakeholders or stripping jargon from an analysis.
---

# plain-english: Zero-Jargon, Zero-Dropped-Facts Filter

Follow the shared invariants in [../_shared/tone-guide.md](../_shared/tone-guide.md):
zero unexplained jargon, zero dropped facts, zero preamble, peer-level respect,
and proportionate length.

## Read, Write, and Proof Boundary

- **Reads:** the supplied text, diagnosis record, logs, or files to translate.
- **Writes:** read-only. Never edits repository files, commits, or mutates
  external state.
- **Proof:** before replying, verify the rewritten output against the source
  fact inventory so 100% of facts, numbers, caveats, risks, and next steps
  survive with secrets redacted (`<REDACTED>`).

## Procedure

### 1. Inventory the facts

Extract every load-bearing fact from the source before rewriting:
- what happened and who or what is affected,
- exact counts, timings, versions, error symptoms, or scope boundaries,
- root cause and concrete fix or decision,
- remaining risks, caveats, unknowns, and required next actions.

Redact any credentials, tokens, or auth headers (`<REDACTED>`).

**Done when:** every factual detail in the source is captured in your working
inventory.

### 2. Translate the language, preserve the truth

Rewrite the inventory in direct everyday English:
- replace internal shorthand, stack-trace phrasing, and subsystem jargon with
  plain descriptions of what actually happens,
- keep exact identifiers, commands, paths, or status codes when the reader needs
  them to act, and define each in one short clause on first use,
- write at peer level — crisp, direct, never condescending.

**Done when:** a smart stakeholder outside engineering can read every sentence
without stumbling over unexplained jargon.

### 3. Deliver with zero preamble

Output the rewritten text immediately. Skip meta-commentary ("Here is the
plain-English version:", "In summary:") and closing filler.

### 4. Fact-parity check

Compare the draft item by item against your step 1 inventory. Restore any
dropped number, scope limit, failure mode, caveat, or uncertainty before
replying.

**Done when:** 100% of source facts are present and zero unexplained jargon
remains.

## Stakeholder RCA Shape

When rewriting a bug diagnosis or incident closeout (for example from
`b-diagnose`), use these four crisp blocks — omit any empty filler:

- **What broke:** user-visible symptom, scope, and impact.
- **Why it happened:** root cause in plain language, keeping real caveats.
- **What fixed it:** the concrete change and any remaining risk or follow-up.
- **How we know it stays fixed:** the verification or regression check that now
  guards it.
