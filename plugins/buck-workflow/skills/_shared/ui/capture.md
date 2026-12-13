# Capture Hygiene, Frame Naming & Redaction

## Deterministic Capture Rules

1. **Standard viewports:** capture desktop at `1440×900` by default; add mobile
   at `390×844` whenever responsive layout or navigation is in scope.
2. **Wait for settled state:** wait for network idle, font load, and active
   transitions to settle before shooting a frame. Avoid fixed blind sleeps when
   a concrete DOM/network selector exists.
3. **Deterministic frame names:**
   - Tour / QA: `01-<route-or-state>.png`, `02-<interaction>.png` (or `.gif` for
     multi-step animations).
   - Diff (`--changes` / `--before-after`): `before-<slug>.png` and
     `after-<slug>.png` with identical viewport and scroll position.
4. **Capture runtime signals alongside frames:** record browser `console`
   errors, uncaught `pageerror` exceptions, and failed (`>= 400` or aborted)
   network requests for every step.
5. **Inspect frames before prose:** read the captured screenshots directly
   before reading PR descriptions or ticket claims so expectations do not hide
   real visual defects.

## Redaction & Containment

- Scrub tokens, cookies, auth headers, and private credentials to `<REDACTED>`
  before saving console/network logs, manifests, or HTML reports.
- Keep all frame paths relative to the capture directory; `qa-manifest.ts`
  refuses image paths that escape the capture root when embedding base64 images
  into self-contained HTML.
