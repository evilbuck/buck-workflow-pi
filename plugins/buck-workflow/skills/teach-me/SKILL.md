---
name: teach-me
description: Explain code, diffs, or systems in plain English using a structured teaching arc (ground-truth check, 1000ft view, zoom into exact change, how it fits, optional deeper/quiz loop). Use when walking through code, onboarding onto a change, or structuring a human-facing PR narrative.
---

# teach-me: Structured Plain-English Walkthrough

Follow the shared invariants in [../_shared/tone-guide.md](../_shared/tone-guide.md):
zero unexplained jargon, zero dropped facts, zero preamble, peer-level respect,
and proportionate length.

## Read, Write, and Proof Boundary

- **Reads:** referenced source files, diffs, commits, docs, or current session
  context to verify ground truth.
- **Writes:** read-only. Never edits repository files, runs mutating commands,
  or writes `.context/` artifacts unless the caller explicitly asks to save a
  document.
- **Proof:** every behavior, file path, symbol, and command named in the
  walkthrough is verified directly against current source or diff output before
  stating it. Mark unverified assumptions explicitly.

## Procedure

Run these five steps in order. Scale depth to the size of the target — a small
change gets a tight one-screen walkthrough, never an essay.

### 1. Ground-truth check

Read the actual files, diff, or commits for the target before explaining. Never
infer behavior from filenames or memory alone.

**Done when:** every factual claim you plan to make is backed by direct current
source.

### 2. 1000ft view

Open immediately (zero preamble) with 1–3 sentences stating:
- what problem this solves or what job this component owns,
- the high-level shape of the solution, and
- for a diff or PR, how many major changes it contains.

**Done when:** a reader outside this subsystem understands the "why" and overall
shape before seeing any file names.

### 3. Zoom into the exact change

Walk through each major piece in logical or execution order:
- state what the system now does (or how the piece works),
- show the concrete steps naming real files, symbols, commands, or workflows,
- explain any unavoidable technical term in one short clause on first use, and
- keep 100% of real caveats, edge cases, numbers, and limits.

**Done when:** every concrete change or mechanism in scope is accounted for with
accurate paths and zero unexplained jargon.

### 4. How it fits

Connect the target back to the rest of the system:
- who calls it or what triggers it,
- what architectural decisions or trade-offs shaped it, and
- anything pertinent a reviewer or new reader needs to watch for.

**Done when:** the reader can place the change in the surrounding architecture
and understands why alternatives were not chosen.

### 5. Optional deeper / quiz loop

- **Interactive sessions:** end with one short line offering to zoom deeper into
  a specific part or run a quick check-your-understanding question. Stop and let
  the reader steer.
- **Non-interactive artifacts** (such as PR descriptions synthesized by `b-pr`):
  omit this step and end cleanly after step 4 / verification notes.
