# Cotton Rd Pro

## Current State
The app has a manual two-step Uster HVI 1000 calibration: the user must place a dark tile (Step 1) and a light tile (Step 2) before scanning. The Scan button is blocked until both calibration steps are complete. The calibration data is stored as `HVICalibration` with scale/offset for Rd and +b. All analysis is in `colorAnalysis.ts` and the UI is in `ScannerView.tsx`.

## Requested Changes (Diff)

### Add
- Auto-calibration system: when the camera starts, automatically compute a calibration baseline from the live camera feed using statistical analysis of the ROI pixels (luminance min/max sampling over a short window of frames)
- `computeAutoCalibration(lab: LabValues): HVICalibration` function in `colorAnalysis.ts` that maps the current scene's Lab to the standard HVI scale using a single-point adaptive approach (assumes typical indoor/warehouse lighting, maps the captured white point to the known HVI light target reference)
- Auto-calibration runs silently on camera start and refreshes periodically (every 30s) in the background
- "Auto-calibrated" status badge in the UI
- Optional manual recalibration button for power users

### Modify
- `ScannerView.tsx`: remove the mandatory two-step calibration gate; the Scan button is enabled as soon as the camera is active and auto-calibration has completed (typically within 1-2 seconds of camera start)
- Replace the calibration step progress UI with a compact auto-calibration status card showing "Auto-calibrated" or "Calibrating..." state
- Tips panel updated to reflect auto-calibration workflow

### Remove
- Manual Step 1 (dark tile) and Step 2 (light tile) buttons
- `calibStep` state and associated UI logic
- Mandatory calibration instructions/prompts

## Implementation Plan
1. Add `computeAutoCalibration(lab: LabValues): HVICalibration` to `colorAnalysis.ts` -- uses a single reference frame, treating the ROI's luminance as an adaptive white point estimate
2. Add `captureAutoCalibration()` logic in `ScannerView.tsx` that fires after camera starts, samples a few frames for stability, and sets calibration state automatically
3. Add a periodic refresh interval (30s) to keep calibration current as lighting changes
4. Replace two-step calibration UI with a single "Auto-calibrated" / "Calibrating..." status badge
5. Remove all `calibStep` gating logic; enable Scan button once `isActive && calibration !== null`
6. Keep a "Recalibrate" button for users who want to manually trigger a fresh auto-calibration
7. Validate and deploy
