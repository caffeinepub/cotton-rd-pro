import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flashlight,
  FlashlightOff,
  Loader2,
  RefreshCw,
  RotateCcw,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { AppUser } from "../backend.d.ts";
import { useAddScan, useSyncOfflineScans } from "../hooks/useQueries";
import {
  type CottonGrade,
  type CottonMeasurement,
  type HVICalibration,
  type LabValues,
  computeAutoCalibration,
  computeCottonValues,
  extractLabFromVideo,
  getCottonGrade,
  getGradeColorClass,
  sampleAmbientLab,
} from "../utils/colorAnalysis";

interface ScanResult {
  rd: number;
  plusB: number;
  grade: CottonGrade;
  timestamp: Date;
}

const ROI_FRACTION = 0.6;
// Auto-recalibration interval in ms (30 seconds)
const AUTO_RECAL_INTERVAL_MS = 30_000;

interface ScannerViewProps {
  currentUser: AppUser;
}

export default function ScannerView({ currentUser }: ScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const autoCalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Automatic calibration state
  const [calibration, setCalibration] = useState<HVICalibration | null>(null);
  const [isAutoCalibrating, setIsAutoCalibrating] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  // Sample detail fields
  const [companyName, setCompanyName] = useState("");
  const [lotNo, setLotNo] = useState("");
  const [prNo, setPrNo] = useState("");

  const addScan = useAddScan();

  // Sync offline scans to backend on mount
  useSyncOfflineScans();

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const getCanvas = useCallback((): HTMLCanvasElement => {
    if (!offscreenCanvasRef.current) {
      const canvas = document.createElement("canvas");
      offscreenCanvasRef.current = canvas;
    }
    return offscreenCanvasRef.current;
  }, []);

  /**
   * Run automatic calibration silently by sampling ambient frames.
   * Does NOT require any physical tiles.
   */
  const runAutoCalibration = useCallback(
    async (silent = false) => {
      if (!videoRef.current || !isActive) return;

      if (!silent) setIsAutoCalibrating(true);

      const canvas = getCanvas();
      const ambientLab = await sampleAmbientLab(
        videoRef.current,
        ROI_FRACTION,
        canvas,
        5,
        60,
      );

      if (ambientLab) {
        const cal = computeAutoCalibration(ambientLab);
        setCalibration(cal);
        if (!silent) {
          toast.success("Auto-calibration updated", {
            description: "Ready to scan cotton.",
            duration: 2500,
          });
        }
      } else if (!silent) {
        toast.error("Auto-calibration failed — check camera");
      }

      if (!silent) setIsAutoCalibrating(false);
    },
    [isActive, getCanvas],
  );

  // Keep a stable ref so interval callback always calls the latest version
  const runAutoCalibrationRef = useRef(runAutoCalibration);
  runAutoCalibrationRef.current = runAutoCalibration;

  const startCamera = useCallback(async () => {
    if (isLoading) return;
    setIsLoading(true);
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsActive(true);

        const [track] = stream.getVideoTracks();
        const capabilities =
          track.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
        setTorchSupported(!!capabilities.torch);
      }
    } catch (err: unknown) {
      const error = err as { name?: string };
      if (error.name === "NotAllowedError") {
        setCameraError(
          "Camera permission denied. Please allow camera access and reload.",
        );
      } else if (error.name === "NotFoundError") {
        setCameraError("No camera found on this device.");
      } else {
        setCameraError(
          "Unable to start camera. Please check your device and try again.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [isLoading]);

  const stopCamera = useCallback(() => {
    if (autoCalTimerRef.current) {
      clearInterval(autoCalTimerRef.current);
      autoCalTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setTorchOn(false);
    setCalibration(null);
  }, []);

  // Trigger auto-calibration once camera becomes active
  useEffect(() => {
    if (!isActive) return;

    // Initial auto-calibration after a short warm-up delay
    const initTimer = setTimeout(async () => {
      const canvas = getCanvas();
      if (!videoRef.current) return;
      setIsAutoCalibrating(true);
      const ambientLab: LabValues | null = await sampleAmbientLab(
        videoRef.current,
        ROI_FRACTION,
        canvas,
        5,
        80,
      );
      if (ambientLab) {
        setCalibration(computeAutoCalibration(ambientLab));
      }
      setIsAutoCalibrating(false);
    }, 800);

    // Periodic re-calibration every 30s (silent)
    autoCalTimerRef.current = setInterval(() => {
      runAutoCalibrationRef.current(true);
    }, AUTO_RECAL_INTERVAL_MS);

    return () => {
      clearTimeout(initTimer);
      if (autoCalTimerRef.current) {
        clearInterval(autoCalTimerRef.current);
        autoCalTimerRef.current = null;
      }
    };
  }, [isActive, getCanvas]);

  const startCameraRef = useRef(startCamera);
  const stopCameraRef = useRef(stopCamera);
  startCameraRef.current = startCamera;
  stopCameraRef.current = stopCamera;

  useEffect(() => {
    startCameraRef.current();
    return () => stopCameraRef.current();
  }, []);

  const toggleTorch = useCallback(async () => {
    if (!streamRef.current || !torchSupported) return;
    const [track] = streamRef.current.getVideoTracks();
    const newTorchState = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: newTorchState } as MediaTrackConstraintSet],
      });
      setTorchOn(newTorchState);
    } catch {
      toast.error("Torch control not available");
    }
  }, [torchOn, torchSupported]);

  const handleScan = useCallback(async () => {
    if (!videoRef.current || !isActive || !calibration) return;

    setIsScanning(true);
    await new Promise((r) => setTimeout(r, 100));

    const canvas = getCanvas();
    const lab = extractLabFromVideo(videoRef.current, ROI_FRACTION, canvas);

    if (!lab) {
      toast.error("Failed to capture frame");
      setIsScanning(false);
      return;
    }

    const measurement: CottonMeasurement = computeCottonValues(
      lab,
      calibration,
    );
    const grade = getCottonGrade(measurement.rd, measurement.plusB);

    const now = BigInt(Date.now());
    const timestamp = now * 1_000_000n;
    const id = timestamp + BigInt(Math.floor(Math.random() * 65536));

    const result: ScanResult = {
      rd: measurement.rd,
      plusB: measurement.plusB,
      grade,
      timestamp: new Date(),
    };

    setLastResult(result);

    try {
      await addScan.mutateAsync({
        id,
        timestamp,
        rdValue: measurement.rd,
        plusBValue: measurement.plusB,
        grade,
        note: "",
        companyName,
        lotNo,
        prNo,
        userId: currentUser.id,
      });
      toast.success(`Grade: ${grade}`, {
        description: `Rd: ${measurement.rd.toFixed(1)} | +b: ${measurement.plusB.toFixed(1)}`,
      });
    } catch {
      toast.error("Failed to save scan");
    }

    setIsScanning(false);
  }, [
    isActive,
    calibration,
    getCanvas,
    addScan,
    companyName,
    lotNo,
    prNo,
    currentUser.id,
  ]);

  const roiSize = Math.floor(
    Math.min(containerSize.width, containerSize.height) * ROI_FRACTION,
  );
  const roiOffset = {
    left: Math.floor((containerSize.width - roiSize) / 2),
    top: Math.floor((containerSize.height - roiSize) / 2),
  };

  const isCalibrated = calibration !== null && !isAutoCalibrating;

  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Camera Viewport */}
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-xl bg-black panel-glow"
        style={{ aspectRatio: "4/3", maxHeight: "60vh" }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
          style={{ opacity: isActive ? 1 : 0, transition: "opacity 0.3s" }}
        />

        {isActive && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `
                linear-gradient(to right,
                  rgba(8,9,18,0.7) 0%,
                  transparent ${roiOffset.left}px,
                  transparent ${roiOffset.left + roiSize}px,
                  rgba(8,9,18,0.7) 100%
                ),
                linear-gradient(to bottom,
                  rgba(8,9,18,0.7) 0%,
                  transparent ${roiOffset.top}px,
                  transparent ${roiOffset.top + roiSize}px,
                  rgba(8,9,18,0.7) 100%
                )
              `,
            }}
          />
        )}

        {isActive && containerSize.width > 0 && (
          <div
            className={`roi-frame ${isScanning ? "scanning-active" : ""}`}
            style={{
              left: roiOffset.left,
              top: roiOffset.top,
              width: roiSize,
              height: roiSize,
            }}
          >
            <div className="roi-corner-tr" />
            <div className="roi-corner-bl" />
            {isScanning && <div className="scan-line" />}
          </div>
        )}

        {isActive && torchSupported && (
          <button
            type="button"
            onClick={toggleTorch}
            data-ocid="scanner.torch.toggle"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white border border-white/20 hover:bg-black/70 transition-colors"
            aria-label={torchOn ? "Turn off flash" : "Turn on flash"}
          >
            {torchOn ? (
              <Flashlight className="w-4 h-4 text-amber-400" />
            ) : (
              <FlashlightOff className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Auto-calibration overlay hint */}
        {isActive && isAutoCalibrating && (
          <div className="absolute bottom-3 left-0 right-0 flex justify-center pointer-events-none">
            <div className="bg-black/70 backdrop-blur-sm rounded-full px-3 py-1.5 border border-white/10 flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin text-primary" />
              <span className="text-[10px] font-mono text-primary tracking-widest uppercase">
                Auto-calibrating…
              </span>
            </div>
          </div>
        )}

        {isActive && isCalibrated && (
          <div className="absolute bottom-3 left-0 right-0 flex justify-center pointer-events-none">
            <div className="bg-black/70 backdrop-blur-sm rounded-full px-3 py-1.5 border border-green-500/30 flex items-center gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-green-400" />
              <span className="text-[10px] font-mono text-green-400 tracking-widest uppercase">
                Auto-calibrated
              </span>
            </div>
          </div>
        )}

        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Starting camera…</p>
            </div>
          </div>
        )}

        {cameraError && !isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90 p-4">
            <div className="flex flex-col items-center gap-4 text-center max-w-xs">
              <div className="w-12 h-12 rounded-full bg-destructive/20 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-destructive" />
              </div>
              <div>
                <p className="font-display font-bold text-foreground mb-1">
                  Camera Error
                </p>
                <p className="text-sm text-muted-foreground">{cameraError}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={startCamera}
                data-ocid="scanner.camera.button"
                className="gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Try Again
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !cameraError && !isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90">
            <div className="flex flex-col items-center gap-3">
              <Camera className="w-10 h-10 text-muted-foreground" />
              <Button
                size="sm"
                onClick={startCamera}
                data-ocid="scanner.camera.button"
                className="gap-2"
              >
                <Camera className="w-4 h-4" />
                Start Camera
              </Button>
            </div>
          </div>
        )}

        {isActive && (
          <div
            className="absolute text-[10px] text-amber-400/70 font-mono pointer-events-none tracking-widest uppercase"
            style={{
              left: roiOffset.left,
              top: roiOffset.top - 18,
            }}
          >
            ROI
          </div>
        )}
      </div>

      {/* Auto-Calibration Status Card */}
      <div
        data-ocid="scanner.calibration.card"
        className="rounded-xl border border-border bg-card px-4 py-3 flex items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-primary" />
          <div>
            <span className="text-xs font-medium text-foreground">
              Auto-Calibration
            </span>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {isAutoCalibrating
                ? "Sampling ambient light…"
                : isCalibrated
                  ? "Calibrated from ambient light · refreshes every 30s"
                  : "Waiting for camera…"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAutoCalibrating ? (
            <Badge
              variant="outline"
              className="gap-1.5 text-xs border-primary/30 bg-primary/10 text-primary"
              data-ocid="scanner.calibration.loading_state"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              Calibrating
            </Badge>
          ) : isCalibrated ? (
            <Badge
              variant="outline"
              className="gap-1.5 text-xs border-green-500/30 bg-green-500/10 text-green-400"
              data-ocid="scanner.calibration.success_state"
            >
              <CheckCircle2 className="w-3 h-3" />
              Ready
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1.5 text-xs border-muted-foreground/30 bg-muted/10 text-muted-foreground"
              data-ocid="scanner.calibration.loading_state"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              Starting…
            </Badge>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => runAutoCalibration(false)}
            disabled={!isActive || isAutoCalibrating || isScanning}
            data-ocid="scanner.recalibrate.button"
            title="Re-run automatic calibration"
            className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-3 h-3" />
            Recal
          </Button>
        </div>
      </div>

      {/* Sample Details Card */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-xl border border-border bg-card px-4 py-3"
        data-ocid="scanner.details.card"
      >
        <div className="flex items-center gap-2 mb-3">
          <Building2 className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-medium text-foreground">
            Sample Details
          </span>
          <span className="text-[10px] text-muted-foreground ml-auto">
            optional · persists between scans
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {/* Company Name — full width */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="company-name"
              className="text-xs text-muted-foreground"
            >
              Company Name
            </label>
            <Input
              id="company-name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. ABC Cotton Mills"
              className="h-8 text-xs bg-secondary/50 border-border/60 focus:border-primary/50 placeholder:text-muted-foreground/50"
              data-ocid="scanner.details.input"
            />
          </div>

          {/* Lot No. and PR No. — two columns */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="lot-no" className="text-xs text-muted-foreground">
                Lot No.
              </label>
              <Input
                id="lot-no"
                value={lotNo}
                onChange={(e) => setLotNo(e.target.value)}
                placeholder="e.g. L-2024-001"
                className="h-8 text-xs bg-secondary/50 border-border/60 focus:border-primary/50 placeholder:text-muted-foreground/50"
                data-ocid="scanner.lot.input"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="pr-no" className="text-xs text-muted-foreground">
                PR No.
              </label>
              <Input
                id="pr-no"
                value={prNo}
                onChange={(e) => setPrNo(e.target.value)}
                placeholder="e.g. PR-2024-055"
                className="h-8 text-xs bg-secondary/50 border-border/60 focus:border-primary/50 placeholder:text-muted-foreground/50"
                data-ocid="scanner.pr.input"
              />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Scan Button */}
      <Button
        onClick={handleScan}
        disabled={!isActive || !isCalibrated || isScanning || isAutoCalibrating}
        data-ocid="scanner.scan.primary_button"
        className="h-14 gap-2 text-base bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 amber-glow transition-all"
      >
        {isScanning ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Scanning…
          </>
        ) : isAutoCalibrating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Auto-calibrating…
          </>
        ) : (
          <>
            <Camera className="w-5 h-5" />
            Scan Cotton
          </>
        )}
      </Button>

      {/* Result Card */}
      <AnimatePresence>
        {lastResult && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="rounded-xl border border-border bg-card panel-glow overflow-hidden"
            data-ocid="scanner.result.card"
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <span className="text-xs text-muted-foreground uppercase tracking-widest font-mono">
                Scan Result
              </span>
              <span className="text-xs text-muted-foreground font-mono">
                {lastResult.timestamp.toLocaleTimeString()}
              </span>
            </div>

            <div className="p-4 grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono">
                  Reflectance (Rd)
                </span>
                <span className="font-mono-data text-4xl font-bold text-foreground leading-none">
                  {lastResult.rd.toFixed(1)}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  %
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono">
                  Yellowness (+b)
                </span>
                <span className="font-mono-data text-4xl font-bold text-foreground leading-none">
                  {lastResult.plusB.toFixed(1)}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  CIE b*
                </span>
              </div>
            </div>

            <div className="px-4 pb-4">
              <div
                className={`rounded-lg px-4 py-3 border text-center ${getGradeColorClass(lastResult.grade)}`}
                data-ocid="scanner.result.panel"
              >
                <div className="text-[10px] uppercase tracking-widest font-mono mb-1 opacity-70">
                  USDA Grade
                </div>
                <div className="font-display font-bold text-lg leading-tight">
                  {lastResult.grade}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tips Panel */}
      <Collapsible open={tipsOpen} onOpenChange={setTipsOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            data-ocid="scanner.tips.toggle"
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-card hover:bg-secondary/50 transition-colors text-left"
          >
            <span className="text-sm font-display font-semibold text-foreground">
              Scanning Tips
            </span>
            {tipsOpen ? (
              <ChevronUp className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-1 rounded-xl border border-border bg-card/50 px-4 py-4"
          >
            <ol className="space-y-3">
              {[
                {
                  num: "01",
                  title: "No calibration tiles needed",
                  desc: "The app automatically calibrates itself from the camera's ambient light when it starts, and refreshes every 30 seconds.",
                },
                {
                  num: "02",
                  title: "Fill the ROI frame with cotton",
                  desc: "Flatten the cotton sample so the centre square is completely covered — no background visible.",
                },
                {
                  num: "03",
                  title: "Use flash for best accuracy",
                  desc: "Enable the flash torch for stable results, especially in dark warehouses or changing ambient lighting.",
                },
                {
                  num: "04",
                  title: "Keep the lens clean",
                  desc: "Cotton lint is highly reflective. Wipe the camera lens free of dust before scanning.",
                },
                {
                  num: "05",
                  title: "Recalibrate if light changes",
                  desc: "Tap the Recal button if you move to a significantly brighter or darker area to refresh the auto-calibration.",
                },
              ].map((tip) => (
                <li key={tip.num} className="flex gap-3">
                  <span className="font-mono-data text-xs text-primary shrink-0 mt-0.5">
                    {tip.num}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {tip.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {tip.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </motion.div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
