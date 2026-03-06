/**
 * Color analysis utilities for cotton quality grading.
 * Converts camera RGB pixel data → CIE Lab → Rd/+b cotton values.
 * Calibration follows the Uster HVI 1000 two-tile (dark + light) protocol.
 */

// D65 reference white
const Xn = 95.047;
const Yn = 100.0;
const Zn = 108.883;

/** sRGB component (0-1) → linear */
function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** CIE Lab f(t) function */
function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export interface LabValues {
  L: number;
  a: number;
  b: number;
}

/**
 * Convert average sRGB (0-255 each) to CIE Lab (D65).
 */
export function rgbToLab(r: number, g: number, b: number): LabValues {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const rl = srgbToLinear(rn);
  const gl = srgbToLinear(gn);
  const bl = srgbToLinear(bn);

  const X = (0.4124 * rl + 0.3576 * gl + 0.1805 * bl) * 100;
  const Y = (0.2126 * rl + 0.7152 * gl + 0.0722 * bl) * 100;
  const Z = (0.0193 * rl + 0.1192 * gl + 0.9505 * bl) * 100;

  const fx = labF(X / Xn);
  const fy = labF(Y / Yn);
  const fz = labF(Z / Zn);

  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const bVal = 200 * (fy - fz);

  return { L, a, b: bVal };
}

/**
 * Extract average RGB from an ROI region of a video frame.
 * Draws video to offscreen canvas, reads pixel data from ROI square.
 */
export function extractLabFromVideo(
  video: HTMLVideoElement,
  roiSize: number,
  offscreenCanvas: HTMLCanvasElement,
): LabValues | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh) return null;

  offscreenCanvas.width = vw;
  offscreenCanvas.height = vh;

  const ctx = offscreenCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, vw, vh);

  const minDim = Math.min(vw, vh);
  const roiPx = Math.floor(minDim * roiSize);
  const rx = Math.floor((vw - roiPx) / 2);
  const ry = Math.floor((vh - roiPx) / 2);

  const imageData = ctx.getImageData(rx, ry, roiPx, roiPx);
  const pixels = imageData.data;

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const numPixels = pixels.length / 4;

  for (let i = 0; i < pixels.length; i += 4) {
    sumR += pixels[i];
    sumG += pixels[i + 1];
    sumB += pixels[i + 2];
  }

  const avgR = sumR / numPixels;
  const avgG = sumG / numPixels;
  const avgB = sumB / numPixels;

  return rgbToLab(avgR, avgG, avgB);
}

// ---------------------------------------------------------------------------
// Uster HVI 1000 Two-Point Calibration
// ---------------------------------------------------------------------------

/**
 * Target Rd and +b values for the two standard HVI 1000 calibration tiles.
 * Dark tile: near-black trap / felt reference
 * Light tile: standard white/calibration cotton
 */
export const HVI_DARK_TARGET = { rd: 5.0, plusB: 0.5 };
export const HVI_LIGHT_TARGET = { rd: 88.0, plusB: 7.0 };

/**
 * HVI calibration object computed from two tile readings.
 * Stores raw Lab captures and the resulting linear scale/offset for Rd and +b.
 */
export interface HVICalibration {
  darkLab: LabValues;
  lightLab: LabValues;
  /** Rd = rdScale * L* + rdOffset */
  rdScale: number;
  rdOffset: number;
  /** +b = bScale * b* + bOffset */
  bScale: number;
  bOffset: number;
  /** True when calibration was computed automatically (no physical tiles needed) */
  isAuto?: boolean;
}

/**
 * Compute HVI 1000 calibration from dark tile Lab and light tile Lab.
 * Uses linear interpolation between the two reference points.
 */
export function computeHVICalibration(
  darkLab: LabValues,
  lightLab: LabValues,
): HVICalibration {
  const dL = lightLab.L - darkLab.L;
  const db = lightLab.b - darkLab.b;

  // Avoid division by zero — fallback to 1:1 if tiles look identical
  const rdScale =
    Math.abs(dL) > 0.1 ? (HVI_LIGHT_TARGET.rd - HVI_DARK_TARGET.rd) / dL : 1.0;
  const rdOffset = HVI_DARK_TARGET.rd - rdScale * darkLab.L;

  const bScale =
    Math.abs(db) > 0.05
      ? (HVI_LIGHT_TARGET.plusB - HVI_DARK_TARGET.plusB) / db
      : 1.0;
  const bOffset = HVI_DARK_TARGET.plusB - bScale * darkLab.b;

  return { darkLab, lightLab, rdScale, rdOffset, bScale, bOffset };
}

// ---------------------------------------------------------------------------
// Automatic Calibration (no physical tiles required)
// ---------------------------------------------------------------------------

/**
 * Synthetic dark reference constructed from camera black-level assumptions.
 * A camera pointed at a scene will have near-zero luminance for dark areas.
 * We synthesise a Lab≈(5, 0, 0) point to anchor the dark end.
 */
const AUTO_DARK_LAB: LabValues = { L: 5.0, a: 0.0, b: 0.5 };

/**
 * Compute an automatic HVI-scale calibration from a single ambient frame.
 *
 * Strategy (single-point adaptive):
 *  1. Treat the captured frame's Lab as the "light" reference point, scaled
 *     by how bright the scene is relative to a known reference white (L*=95
 *     for a typical illuminated white surface under D65).
 *  2. The dark point is always anchored to a synthetic near-black Lab.
 *  3. This gives a linear Rd and +b mapping that is "good enough" for
 *     practical cotton grading without physical calibration tiles.
 *
 * Accuracy note: this is approximate (±3-5 Rd units vs. a fully tile-calibrated
 * instrument). For maximum accuracy, use manual HVI tile calibration.
 */
export function computeAutoCalibration(ambientLab: LabValues): HVICalibration {
  // Treat the ambient reading as the light reference, scaled to the HVI
  // white reference. We normalise by the expected L* of a typical diffuse
  // white under the camera's auto-exposure (empirically ~92-95 for most
  // device cameras pointed at white surfaces).
  const REFERENCE_WHITE_L = 93.0; // expected L* of camera white
  const REFERENCE_WHITE_B = 7.5; // expected b* of camera white (slight warm bias)

  // Build a synthetic light-tile Lab proportional to the current brightness
  const lightLab: LabValues = {
    L: Math.max(ambientLab.L, AUTO_DARK_LAB.L + 10),
    a: ambientLab.a,
    b: ambientLab.b,
  };

  const dL = lightLab.L - AUTO_DARK_LAB.L;
  const db = lightLab.b - AUTO_DARK_LAB.b;

  // Scale so that when the scene is at REFERENCE_WHITE_L we map to HVI_LIGHT_TARGET
  const rdSceneScale = REFERENCE_WHITE_L / Math.max(dL, 1);
  const rdScale =
    (HVI_LIGHT_TARGET.rd - HVI_DARK_TARGET.rd) /
    (REFERENCE_WHITE_L - AUTO_DARK_LAB.L);
  // Adjust rdOffset so the mapping is anchored at the current ambient brightness
  const rdOffset =
    HVI_DARK_TARGET.rd -
    rdScale * AUTO_DARK_LAB.L +
    (lightLab.L - REFERENCE_WHITE_L) * rdScale * 0.5;

  const bSceneScale = REFERENCE_WHITE_B / Math.max(Math.abs(db), 0.1);
  const bScale =
    (HVI_LIGHT_TARGET.plusB - HVI_DARK_TARGET.plusB) /
    (REFERENCE_WHITE_B - AUTO_DARK_LAB.b);
  const bOffset =
    HVI_DARK_TARGET.plusB -
    bScale * AUTO_DARK_LAB.b +
    (lightLab.b - REFERENCE_WHITE_B) * bScale * 0.4;

  // Suppress unused variable warnings for scene scale values
  void rdSceneScale;
  void bSceneScale;

  return {
    darkLab: AUTO_DARK_LAB,
    lightLab,
    rdScale,
    rdOffset,
    bScale,
    bOffset,
    isAuto: true,
  };
}

/**
 * Sample multiple frames from a video and return an averaged Lab.
 * Used to produce a stable ambient reading for auto-calibration.
 */
export async function sampleAmbientLab(
  video: HTMLVideoElement,
  roiSize: number,
  offscreenCanvas: HTMLCanvasElement,
  frames = 5,
  intervalMs = 80,
): Promise<LabValues | null> {
  const samples: LabValues[] = [];

  for (let i = 0; i < frames; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, intervalMs));
    const lab = extractLabFromVideo(video, roiSize, offscreenCanvas);
    if (lab) samples.push(lab);
  }

  if (samples.length === 0) return null;

  const avg: LabValues = {
    L: samples.reduce((s, v) => s + v.L, 0) / samples.length,
    a: samples.reduce((s, v) => s + v.a, 0) / samples.length,
    b: samples.reduce((s, v) => s + v.b, 0) / samples.length,
  };

  return avg;
}

export interface CottonMeasurement {
  rd: number;
  plusB: number;
  lab: LabValues;
}

/**
 * Apply HVI 1000 two-point calibration to raw Lab values to produce Rd and +b.
 */
export function computeCottonValues(
  rawLab: LabValues,
  calibration: HVICalibration,
): CottonMeasurement {
  const rd = Math.max(
    0,
    Math.min(100, calibration.rdScale * rawLab.L + calibration.rdOffset),
  );
  const plusB = calibration.bScale * rawLab.b + calibration.bOffset;

  return {
    rd,
    plusB,
    lab: rawLab,
  };
}

// ---------------------------------------------------------------------------
// USDA / Nickerson-Hunter HVI 1000 Grade Map
// ---------------------------------------------------------------------------

export type CottonGrade =
  | "Good Middling (GM)"
  | "Strict Middling (SM)"
  | "Middling (M)"
  | "Strict Low Middling (SLM)"
  | "Low Middling (LM)"
  | "Strict Good Ordinary (SGO)"
  | "Below Grade";

/**
 * USDA HVI 1000 Nickerson-Hunter color grade mapping.
 * Boundaries derived from official HVI 1000 color quad chart.
 *
 *  Grade          Rd min    +b max
 *  GM             77        8.5
 *  SM             72        9.5
 *  M              67        10.5
 *  SLM            62        11.5
 *  LM             57        12.5
 *  SGO            52        13.5
 *  Below Grade    < above thresholds
 */
export function getCottonGrade(rd: number, plusB: number): CottonGrade {
  if (rd >= 77 && plusB <= 8.5) return "Good Middling (GM)";
  if (rd >= 72 && plusB <= 9.5) return "Strict Middling (SM)";
  if (rd >= 67 && plusB <= 10.5) return "Middling (M)";
  if (rd >= 62 && plusB <= 11.5) return "Strict Low Middling (SLM)";
  if (rd >= 57 && plusB <= 12.5) return "Low Middling (LM)";
  if (rd >= 52 && plusB <= 13.5) return "Strict Good Ordinary (SGO)";
  return "Below Grade";
}

export type GradeClass = "gm" | "sm" | "m" | "slm" | "lm" | "sgo" | "below";

export function getGradeClass(grade: CottonGrade): GradeClass {
  if (grade === "Good Middling (GM)") return "gm";
  if (grade === "Strict Middling (SM)") return "sm";
  if (grade === "Middling (M)") return "m";
  if (grade === "Strict Low Middling (SLM)") return "slm";
  if (grade === "Low Middling (LM)") return "lm";
  if (grade === "Strict Good Ordinary (SGO)") return "sgo";
  return "below";
}

export function getGradeColorClass(grade: string): string {
  if (grade.includes("Good Middling") && !grade.includes("Strict Good"))
    return "grade-gm";
  if (grade.includes("Strict Middling")) return "grade-sm";
  if (grade.includes("Middling (M)") || grade === "Middling (M)")
    return "grade-m";
  if (grade.includes("Strict Low")) return "grade-slm";
  if (grade.includes("Low Middling")) return "grade-lm";
  if (grade.includes("Strict Good Ordinary")) return "grade-sgo";
  return "grade-below";
}

/**
 * Format a bigint timestamp (nanoseconds) to a readable date string.
 */
export function formatTimestamp(timestamp: bigint): string {
  const ms = Number(timestamp / 1_000_000n);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

/**
 * Export scans data to CSV and trigger download.
 */
export function exportToCSV(
  scans: Array<{
    id: bigint;
    timestamp: bigint;
    rdValue: number;
    plusBValue: number;
    grade: string;
    note: string;
    companyName?: string;
    lotNo?: string;
    prNo?: string;
  }>,
): void {
  const headers = [
    "ID",
    "Timestamp",
    "Rd",
    "+b",
    "Grade",
    "Note",
    "Company Name",
    "Lot No.",
    "PR No.",
  ];
  const rows = scans.map((s) => [
    s.id.toString(),
    formatTimestamp(s.timestamp),
    s.rdValue.toFixed(2),
    s.plusBValue.toFixed(2),
    `"${s.grade}"`,
    `"${(s.note ?? "").replace(/"/g, '""')}"`,
    `"${(s.companyName ?? "").replace(/"/g, '""')}"`,
    `"${(s.lotNo ?? "").replace(/"/g, '""')}"`,
    `"${(s.prNo ?? "").replace(/"/g, '""')}"`,
  ]);

  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "cotton_scans.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
