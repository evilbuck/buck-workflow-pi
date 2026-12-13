#!/usr/bin/env bun
/** Render self-contained filterable HTML QA verdict docs and objective walk-ui Markdown summaries. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  embedLocalImageAsDataUri,
  QA_VERDICTS,
  summarizeQaManifest,
  UiManifestError,
  validateQaManifest,
  validateWalkManifest,
  type QaCheck,
  type QaEvidence,
  type QaManifest,
  type QaSummary,
  type WalkManifest,
} from "./qa-manifest.js";

export interface RenderQaOptions {
  baseDir?: string;
  embedImages?: boolean;
}

const VERDICT_CLASS: Record<QaCheck["verdict"], string> = {
  Pass: "pass",
  "Pass with observations": "obs",
  Fail: "fail",
  "Not run": "not-run",
};

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function resolveEvidenceUri(item: QaEvidence, opts: RenderQaOptions): string | undefined {
  const isMedia = item.kind === "screenshot" || item.kind === "gif";
  if (!isMedia) return undefined;
  if (item.dataUri) return item.dataUri;
  if (!item.path || opts.embedImages === false || !opts.baseDir) return undefined;
  return embedLocalImageAsDataUri(item.path, opts.baseDir);
}

function renderEvidenceItem(item: QaEvidence, opts: RenderQaOptions): string {
  const label = escapeHtml(item.label);
  const uri = resolveEvidenceUri(item, opts);
  if (uri) {
    return `<figure class="shot"><img src="${escapeHtml(uri)}" alt="${label}" loading="lazy"><figcaption>${label}</figcaption></figure>`;
  }
  if (item.inlineText) {
    return `<details class="log"><summary>${escapeHtml(item.kind)}: ${label}</summary><pre>${escapeHtml(item.inlineText)}</pre></details>`;
  }
  const ref = item.path ? ` (${escapeHtml(item.path)})` : "";
  return `<div class="ref">${escapeHtml(item.kind)}: ${label}${ref}</div>`;
}

function renderObservations(observations?: string[]): string {
  if (!observations || observations.length === 0) return "";
  const items = observations.map((note) => `<li>${escapeHtml(note)}</li>`).join("");
  return `<ul class="obs-list">${items}</ul>`;
}

function renderCheckCard(check: QaCheck, opts: RenderQaOptions): string {
  const badge = VERDICT_CLASS[check.verdict];
  const retryText = check.retries > 0 ? `<span class="meta">Fresh retries: ${check.retries}</span>` : "";
  const evidenceHtml = check.evidence.map((item) => renderEvidenceItem(item, opts)).join("");
  const searchBlob = escapeHtml(`${check.id} ${check.title} ${check.notes} ${(check.observations ?? []).join(" ")}`.toLowerCase());
  return [
    `<article class="card" data-verdict="${escapeHtml(check.verdict)}" data-search="${searchBlob}">`,
    `<header class="card-head"><div><span class="check-id">${escapeHtml(check.id)}</span><h2>${escapeHtml(check.title)}</h2></div>`,
    `<span class="badge badge-${badge}">${escapeHtml(check.verdict)}</span></header>`,
    `<p class="notes">${escapeHtml(check.notes)}</p>`,
    retryText,
    renderObservations(check.observations),
    evidenceHtml ? `<div class="evidence">${evidenceHtml}</div>` : "",
    `</article>`,
  ].join("\n");
}

function renderKpiBar(summary: QaSummary): string {
  const pills: Array<[string, number, string]> = [
    ["All", summary.total, "all"],
    ["Pass", summary.pass, "pass"],
    ["Pass with observations", summary.passWithObservations, "obs"],
    ["Fail", summary.fail, "fail"],
    ["Not run", summary.notRun, "not-run"],
  ];
  return pills
    .map(([label, count, cls], idx) => {
      const active = idx === 0 ? " active" : "";
      return `<button type="button" class="filter-btn tone-${cls}${active}" data-filter="${escapeHtml(label)}">${escapeHtml(label)} <strong>${count}</strong></button>`;
    })
    .join("");
}

const STYLES = `
:root{--bg:#f7f6f3;--surface:#ffffff;--ink:#1e1e1c;--muted:#5c5b57;--border:#e2dfd9;--pass:#1f6f4a;--pass-bg:#e8f5ee;--obs:#8a5a00;--obs-bg:#fdf4dc;--fail:#a61e22;--fail-bg:#fdeaea;--nr:#4c5563;--nr-bg:#eef1f5;}
*{box-sizing:border-box;}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 ui-sans-serif,system-ui,-apple-system,sans-serif;}
.wrap{max-width:1040px;margin:0 auto;padding:28px 20px 64px;}
.top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:baseline;border-bottom:1px solid var(--border);padding-bottom:14px;margin-bottom:18px;}
h1{margin:0;font-size:1.5rem;}.sub{color:var(--muted);font-size:.9rem;margin:4px 0 0;}
.toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 18px;}
.filter-btn{border:1px solid var(--border);background:var(--surface);color:var(--ink);border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit;font-size:.88rem;}
.filter-btn.active{outline:2px solid var(--ink);font-weight:600;}
.search{margin-left:auto;min-width:210px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);font:inherit;}
.cards{display:grid;gap:14px;}
.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;}
.card[hidden]{display:none;}
.card-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;}
.card-head h2{margin:2px 0 0;font-size:1.05rem;}.check-id{font:12px ui-monospace,monospace;color:var(--muted);}
.badge{padding:3px 10px;border-radius:999px;font-size:.82rem;font-weight:600;white-space:nowrap;}
.badge-pass{background:var(--pass-bg);color:var(--pass);}.badge-obs{background:var(--obs-bg);color:var(--obs);}
.badge-fail{background:var(--fail-bg);color:var(--fail);}.badge-not-run{background:var(--nr-bg);color:var(--nr);}
.notes{margin:10px 0 8px;}.meta{display:inline-block;font-size:.82rem;color:var(--muted);margin-bottom:8px;}
.obs-list{margin:6px 0 10px;padding-left:20px;color:var(--obs);}
.evidence{display:grid;gap:10px;margin-top:10px;}
.shot{margin:0;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:#faf9f6;}
.shot img{display:block;max-width:100%;height:auto;}.shot figcaption{padding:6px 10px;font-size:.82rem;color:var(--muted);}
.log summary{cursor:pointer;font-size:.88rem;color:var(--muted);}.log pre{margin:6px 0 0;padding:10px;background:#f3f1ec;border-radius:8px;overflow:auto;font:12.5px/1.45 ui-monospace,monospace;}
.empty{display:none;padding:24px;text-align:center;color:var(--muted);border:1px dashed var(--border);border-radius:12px;}
`.trim();

const FILTER_SCRIPT = `
(function(){
  var verdict = "All";
  var buttons = document.querySelectorAll(".filter-btn");
  var cards = document.querySelectorAll(".card");
  var search = document.getElementById("qa-search");
  var empty = document.getElementById("qa-empty");
  function apply(){
    var q = (search.value || "").trim().toLowerCase();
    var shown = 0;
    cards.forEach(function(card){
      var okVerdict = verdict === "All" || card.getAttribute("data-verdict") === verdict;
      var okText = !q || (card.getAttribute("data-search") || "").indexOf(q) !== -1;
      var visible = okVerdict && okText;
      card.hidden = !visible;
      if (visible) shown += 1;
    });
    empty.style.display = shown === 0 ? "block" : "none";
  }
  buttons.forEach(function(btn){
    btn.addEventListener("click", function(){
      verdict = btn.getAttribute("data-filter") || "All";
      buttons.forEach(function(b){ b.classList.toggle("active", b === btn); });
      apply();
    });
  });
  search.addEventListener("input", apply);
})();
`.trim();

export function renderQaHtml(rawManifest: QaManifest, opts: RenderQaOptions = {}): string {
  const manifest = validateQaManifest(rawManifest);
  const summary = summarizeQaManifest(manifest);
  const cards = manifest.checks.map((check) => renderCheckCard(check, opts)).join("\n");
  const verdictMeta = QA_VERDICTS.join(" / ");
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${escapeHtml(manifest.title)}</title>`,
    `<style>${STYLES}</style>`,
    "</head>",
    "<body>",
    '<main class="wrap">',
    `<header class="top"><div><h1>${escapeHtml(manifest.title)}</h1>`,
    `<p class="sub">Target: ${escapeHtml(manifest.target)} · Mode: ${escapeHtml(manifest.mode)} · Generated: ${escapeHtml(manifest.generatedAt)}</p></div>`,
    `<div class="sub">Overall: <strong>${escapeHtml(summary.overall)}</strong> (${escapeHtml(verdictMeta)})</div></header>`,
    `<section class="toolbar" aria-label="Filter verdicts">${renderKpiBar(summary)}<input id="qa-search" class="search" type="search" placeholder="Filter checks..."></section>`,
    `<section class="cards">${cards}</section>`,
    '<p id="qa-empty" class="empty">No checks match the active filter.</p>',
    "</main>",
    `<script>${FILTER_SCRIPT}</script>`,
    "</body>",
    "</html>",
  ].join("\n");
}

function escapeMdCell(text: string): string {
  return text.replaceAll("|", "\\|").replace(/\r?\n/g, " ");
}

function renderWalkRow(frame: WalkManifest["frames"][number]): string {
  const label = escapeMdCell(frame.label);
  const note = escapeMdCell(frame.note);
  const before = frame.beforePath ? `![Before: ${label}](${frame.beforePath})` : "—";
  const after = frame.afterPath
    ? `![After: ${label}](${frame.afterPath})`
    : frame.path
      ? `![${label}](${frame.path})`
      : "—";
  return `| ${label} | ${before} | ${after} | ${note} |`;
}

export function renderWalkMarkdown(rawWalk: WalkManifest): string {
  const walk = validateWalkManifest(rawWalk);
  const lines = [
    `## Visual Walkthrough: ${walk.title}`,
    "",
    `Target: \`${walk.target}\` · Mode: \`${walk.mode}\` · Captured: ${walk.generatedAt}`,
    "",
  ];
  const hasDiff = walk.frames.some((frame) => frame.beforePath && frame.afterPath);
  if (hasDiff) {
    lines.push("| Frame | Before | After | Objective Notes |", "|---|---|---|---|");
    for (const frame of walk.frames) lines.push(renderWalkRow(frame));
  } else {
    for (const frame of walk.frames) {
      lines.push(`### ${frame.label}`, "", `![${frame.label}](${frame.path ?? ""})`, "", frame.note, "");
    }
  }
  const oddities = walk.frames.filter((frame) => frame.worthALook);
  if (oddities.length > 0) {
    lines.push("", "### Worth a look (run `/b-qa` to verify)", "");
    for (const frame of oddities) lines.push(`- **${frame.label}**: ${frame.worthALook}`);
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function runWalkCli(args: string[]): void {
  const [inPath, outPath] = args;
  if (!inPath) throw new UiManifestError("Usage: bun render-qa-html.ts --walk <walk-manifest.json> [output.md]");
  const raw = JSON.parse(readFileSync(resolve(inPath), "utf8")) as WalkManifest;
  const md = renderWalkMarkdown(raw);
  if (outPath) {
    const resolvedOut = resolve(outPath);
    mkdirSync(dirname(resolvedOut), { recursive: true });
    writeFileSync(resolvedOut, md, "utf8");
    console.log(JSON.stringify({ frames: raw.frames.length, output: resolvedOut }));
  } else {
    process.stdout.write(md);
  }
}

function runCli(): void {
  try {
    const args = process.argv.slice(2);
    if (args[0] === "--walk") {
      runWalkCli(args.slice(1));
      return;
    }
    const [inPath, outPath, ...flags] = args;
    if (!inPath || !outPath) {
      throw new UiManifestError("Usage: bun render-qa-html.ts <qa-manifest.json> <output.html> [--no-embed]");
    }
    const resolvedIn = resolve(inPath);
    const resolvedOut = resolve(outPath);
    const raw = JSON.parse(readFileSync(resolvedIn, "utf8")) as QaManifest;
    const manifest = validateQaManifest(raw);
    const html = renderQaHtml(manifest, {
      baseDir: dirname(resolvedIn),
      embedImages: !flags.includes("--no-embed"),
    });
    mkdirSync(dirname(resolvedOut), { recursive: true });
    writeFileSync(resolvedOut, html, "utf8");
    console.log(JSON.stringify(summarizeQaManifest(manifest)));
  } catch (error) {
    console.error(error instanceof UiManifestError ? error.message : "Failed to render QA verdict HTML.");
    process.exitCode = 1;
  }
}

if (import.meta.main) runCli();
