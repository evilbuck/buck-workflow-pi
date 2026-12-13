/** Schema, invariant checks, and summary aggregation for /b-qa and /b-walk-ui manifests. */
import { readFileSync, realpathSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

export const QA_VERDICTS = ["Pass", "Pass with observations", "Fail", "Not run"] as const;
export type QaVerdict = (typeof QA_VERDICTS)[number];

export const EVIDENCE_KINDS = ["screenshot", "gif", "log", "console", "network"] as const;
export type QaEvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface QaEvidence {
  kind: QaEvidenceKind;
  label: string;
  path?: string;
  inlineText?: string;
  dataUri?: string;
}

export interface QaCheck {
  id: string;
  title: string;
  verdict: QaVerdict;
  retries: number;
  notes: string;
  observations?: string[];
  evidence: QaEvidence[];
}

export interface QaManifest {
  title: string;
  target: string;
  mode: "criteria" | "smoke" | "before-after";
  generatedAt: string;
  checks: QaCheck[];
}

export interface QaSummary {
  pass: number;
  passWithObservations: number;
  fail: number;
  notRun: number;
  total: number;
  overall: "pass" | "pass_with_observations" | "incomplete" | "fail";
}

export interface WalkFrame {
  id: string;
  label: string;
  note: string;
  path?: string;
  beforePath?: string;
  afterPath?: string;
  worthALook?: string;
}

export interface WalkManifest {
  title: string;
  target: string;
  mode: "tour" | "changes" | "light";
  generatedAt: string;
  frames: WalkFrame[];
}

export class UiManifestError extends Error {}

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new UiManifestError(`Missing or empty string field: ${field}`);
  }
  return value;
}

function hasProofPayload(item: QaEvidence): boolean {
  const fields = [item.path, item.inlineText, item.dataUri];
  return fields.some((entry) => typeof entry === "string" && entry.trim().length > 0);
}

const RASTER_DATA_URI = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;

function validateDataUri(raw: unknown, kind: QaEvidenceKind, checkId: string): string | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string") throw new UiManifestError(`Check ${checkId}: dataUri must be a string.`);
  if (kind !== "screenshot" && kind !== "gif") {
    throw new UiManifestError(`Check ${checkId}: dataUri is only permitted on screenshot or gif evidence.`);
  }
  if (!RASTER_DATA_URI.test(raw)) {
    throw new UiManifestError(`Check ${checkId}: dataUri must be a base64 raster image data URI.`);
  }
  return raw;
}

function validateEvidenceItem(raw: unknown, checkId: string): QaEvidence {
  if (!isRecord(raw)) throw new UiManifestError(`Check ${checkId}: evidence entry must be an object.`);
  const kind = nonEmptyString(raw.kind, `${checkId}.evidence.kind`);
  if (!(EVIDENCE_KINDS as readonly string[]).includes(kind)) {
    throw new UiManifestError(`Check ${checkId}: unsupported evidence kind "${kind}".`);
  }
  const label = nonEmptyString(raw.label, `${checkId}.evidence.label`);
  const typedKind = kind as QaEvidenceKind;
  return {
    kind: typedKind,
    label,
    path: typeof raw.path === "string" ? raw.path : undefined,
    inlineText: typeof raw.inlineText === "string" ? raw.inlineText : undefined,
    dataUri: validateDataUri(raw.dataUri, typedKind, checkId),
  };
}

function validateQaCheck(raw: unknown, seenIds: Set<string>): QaCheck {
  if (!isRecord(raw)) throw new UiManifestError("Each QA check must be an object.");
  const id = nonEmptyString(raw.id, "check.id");
  if (seenIds.has(id)) throw new UiManifestError(`Duplicate check id: ${id}`);
  seenIds.add(id);

  const title = nonEmptyString(raw.title, `${id}.title`);
  const verdict = nonEmptyString(raw.verdict, `${id}.verdict`);
  if (!(QA_VERDICTS as readonly string[]).includes(verdict)) {
    throw new UiManifestError(`Check ${id}: invalid verdict "${verdict}".`);
  }
  const retries = typeof raw.retries === "number" && Number.isInteger(raw.retries) && raw.retries >= 0 ? raw.retries : -1;
  if (retries < 0) throw new UiManifestError(`Check ${id}: retries must be a non-negative integer.`);
  const notes = nonEmptyString(raw.notes, `${id}.notes`);
  if (!Array.isArray(raw.evidence)) throw new UiManifestError(`Check ${id}: evidence must be an array.`);
  const evidence = raw.evidence.map((entry) => validateEvidenceItem(entry, id));

  enforceVerdictInvariants(id, verdict as QaVerdict, retries, evidence);

  const observations = Array.isArray(raw.observations)
    ? raw.observations.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    : undefined;

  return { id, title, verdict: verdict as QaVerdict, retries, notes, observations, evidence };
}

function enforceVerdictInvariants(id: string, verdict: QaVerdict, retries: number, evidence: QaEvidence[]): void {
  const needsProof = verdict === "Pass" || verdict === "Pass with observations";
  if (needsProof && !evidence.some(hasProofPayload)) {
    throw new UiManifestError(`Check ${id}: "${verdict}" requires direct screenshot or log evidence.`);
  }
  if (verdict === "Fail" && retries < 2) {
    throw new UiManifestError(`Check ${id}: "Fail" requires at least 2 fresh-start retries (got ${retries}).`);
  }
}

export function validateQaManifest(raw: unknown): QaManifest {
  if (!isRecord(raw)) throw new UiManifestError("QA manifest must be an object.");
  const title = nonEmptyString(raw.title, "title");
  const target = nonEmptyString(raw.target, "target");
  const mode = nonEmptyString(raw.mode, "mode");
  if (!["criteria", "smoke", "before-after"].includes(mode)) {
    throw new UiManifestError(`Invalid QA mode: ${mode}`);
  }
  const generatedAt = nonEmptyString(raw.generatedAt, "generatedAt");
  if (!Array.isArray(raw.checks) || raw.checks.length === 0) {
    throw new UiManifestError("QA manifest requires a non-empty checks array.");
  }
  const seen = new Set<string>();
  const checks = raw.checks.map((entry) => validateQaCheck(entry, seen));
  return { title, target, mode: mode as QaManifest["mode"], generatedAt, checks };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function validateFramePaths(id: string, raw: Record<string, unknown>): Pick<WalkFrame, "path" | "beforePath" | "afterPath"> {
  const path = optionalString(raw.path);
  const beforePath = optionalString(raw.beforePath);
  const afterPath = optionalString(raw.afterPath);
  if (!path && !(beforePath && afterPath)) {
    throw new UiManifestError(`Frame ${id}: provide path or both beforePath and afterPath.`);
  }
  return { path, beforePath, afterPath };
}

function validateWalkFrame(raw: unknown, seenIds: Set<string>): WalkFrame {
  if (!isRecord(raw)) throw new UiManifestError("Each walk frame must be an object.");
  if (["verdict", "pass", "fail"].some((key) => key in raw)) {
    throw new UiManifestError("Walk manifests are strictly non-judgmental and must not carry verdict fields.");
  }
  const id = nonEmptyString(raw.id, "frame.id");
  if (seenIds.has(id)) throw new UiManifestError(`Duplicate frame id: ${id}`);
  seenIds.add(id);
  const label = nonEmptyString(raw.label, `${id}.label`);
  const note = nonEmptyString(raw.note, `${id}.note`);
  const paths = validateFramePaths(id, raw);
  return { id, label, note, ...paths, worthALook: optionalString(raw.worthALook) };
}

export function validateWalkManifest(raw: unknown): WalkManifest {
  if (!isRecord(raw)) throw new UiManifestError("Walk manifest must be an object.");
  if ("verdict" in raw || "overall" in raw) {
    throw new UiManifestError("Walk manifests are strictly non-judgmental and must not carry verdict fields.");
  }
  const title = nonEmptyString(raw.title, "title");
  const target = nonEmptyString(raw.target, "target");
  const mode = nonEmptyString(raw.mode, "mode");
  if (!["tour", "changes", "light"].includes(mode)) {
    throw new UiManifestError(`Invalid walk mode: ${mode}`);
  }
  const generatedAt = nonEmptyString(raw.generatedAt, "generatedAt");
  if (!Array.isArray(raw.frames) || raw.frames.length === 0) {
    throw new UiManifestError("Walk manifest requires a non-empty frames array.");
  }
  const seen = new Set<string>();
  const frames = raw.frames.map((entry) => validateWalkFrame(entry, seen));
  return { title, target, mode: mode as WalkManifest["mode"], generatedAt, frames };
}

export function summarizeQaManifest(manifest: QaManifest): QaSummary {
  const counts = { pass: 0, passWithObservations: 0, fail: 0, notRun: 0 };
  for (const check of manifest.checks) {
    if (check.verdict === "Pass") counts.pass += 1;
    else if (check.verdict === "Pass with observations") counts.passWithObservations += 1;
    else if (check.verdict === "Fail") counts.fail += 1;
    else counts.notRun += 1;
  }
  const overall = computeOverall(counts);
  return { ...counts, total: manifest.checks.length, overall };
}

function computeOverall(counts: {
  pass: number;
  passWithObservations: number;
  fail: number;
  notRun: number;
}): QaSummary["overall"] {
  if (counts.fail > 0) return "fail";
  if (counts.notRun > 0) return "incomplete";
  if (counts.passWithObservations > 0) return "pass_with_observations";
  return "pass";
}

function assertWithinRoot(root: string, targetPath: string, originalPath: string): void {
  const rel = relative(root, targetPath);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new UiManifestError(`Image path escapes allowed capture root (outside directory): ${originalPath}`);
  }
}

export function embedLocalImageAsDataUri(imagePath: string, allowedRoot: string): string {
  const root = realpathSync(allowedRoot);
  const candidate = isAbsolute(imagePath) ? resolve(imagePath) : resolve(root, imagePath);
  assertWithinRoot(root, candidate, imagePath);
  let resolved: string;
  try {
    resolved = realpathSync(candidate);
  } catch {
    throw new UiManifestError(`Capture image not found: ${imagePath}`);
  }
  assertWithinRoot(root, resolved, imagePath);
  const mime = IMAGE_MIME[extname(resolved).toLowerCase()];
  if (!mime) throw new UiManifestError(`Unsupported image extension for embedding: ${imagePath}`);
  return `data:${mime};base64,${readFileSync(resolved).toString("base64")}`;
}
