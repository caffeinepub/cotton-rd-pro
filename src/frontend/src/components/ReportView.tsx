import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Download, FileText, Printer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AppUser } from "../backend.d.ts";
import type { CottonScan } from "../hooks/useQueries";
import {
  useGetAllScans,
  useGetScansByUser,
  useListUsers,
} from "../hooks/useQueries";
import {
  exportToCSV,
  formatTimestamp,
  getCottonGrade,
  getGradeColorClass,
} from "../utils/colorAnalysis";

// ─────────────────────────────────────────────────────────────────────────────
// Grade definitions
// ─────────────────────────────────────────────────────────────────────────────

const GRADES = [
  "Good Middling (GM)",
  "Strict Middling (SM)",
  "Middling (M)",
  "Strict Low Middling (SLM)",
  "Low Middling (LM)",
  "Strict Good Ordinary (SGO)",
  "Below Grade",
] as const;

const GRADE_BAR_COLORS: Record<string, string> = {
  "Good Middling (GM)": "oklch(0.72 0.16 145)",
  "Strict Middling (SM)": "oklch(0.7 0.14 130)",
  "Middling (M)": "oklch(0.85 0.14 80)",
  "Strict Low Middling (SLM)": "oklch(0.8 0.16 65)",
  "Low Middling (LM)": "oklch(0.72 0.16 50)",
  "Strict Good Ordinary (SGO)": "oklch(0.6 0.2 35)",
  "Below Grade": "oklch(0.5 0.04 250)",
};

// HVI 1000 Nickerson-Hunter Color Quad grid axes
const RD_ROWS = [85, 80, 75, 70, 65, 60, 55, 50]; // top to bottom = high Rd to low
const B_COLS = [6, 7, 8, 9, 10, 11, 12, 13, 14]; // left to right = low +b to high

// ─────────────────────────────────────────────────────────────────────────────
// Helper: unique sorted values
// ─────────────────────────────────────────────────────────────────────────────

function uniqueValues(scans: CottonScan[], key: keyof CottonScan): string[] {
  const vals = scans
    .map((s) => (s[key] as string) ?? "")
    .filter((v) => v !== "");
  return Array.from(new Set(vals)).sort();
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: statistics
// ─────────────────────────────────────────────────────────────────────────────

function calcStats(scans: CottonScan[]) {
  if (scans.length === 0) return null;
  const rds = scans.map((s) => s.rdValue);
  const bs = scans.map((s) => s.plusBValue);
  return {
    count: scans.length,
    rdMin: Math.min(...rds),
    rdMax: Math.max(...rds),
    rdAvg: rds.reduce((a, b) => a + b, 0) / rds.length,
    bMin: Math.min(...bs),
    bMax: Math.max(...bs),
    bAvg: bs.reduce((a, b) => a + b, 0) / bs.length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

interface ReportViewProps {
  currentUser: AppUser;
}

export default function ReportView({ currentUser }: ReportViewProps) {
  const isAdmin = currentUser.isAdmin;

  // Admin sees all scans; regular user sees only their own
  const allScansQuery = useGetAllScans();
  const userScansQuery = useGetScansByUser(
    !isAdmin ? currentUser.id : undefined,
  );
  const { data: users } = useListUsers();

  const activeQuery = isAdmin ? allScansQuery : userScansQuery;
  const { data: allScans, isLoading, isError } = activeQuery;

  // Admin user filter
  const [filterUserId, setFilterUserId] = useState<string>("all");

  const [filterCompany, setFilterCompany] = useState("all");
  const [filterLot, setFilterLot] = useState("all");
  const [filterPR, setFilterPR] = useState("all");

  // Inject print styles
  const printStyleInjected = useRef(false);
  useEffect(() => {
    if (printStyleInjected.current) return;
    printStyleInjected.current = true;
    const style = document.createElement("style");
    style.setAttribute("data-id", "hvi-print-css");
    style.textContent = `
      @media print {
        .no-print { display: none !important; }
        body { background: #fff !important; color: #111 !important; }
        .print-area {
          background: #fff !important;
          color: #111 !important;
          padding: 0 !important;
          max-width: 100% !important;
        }
        .print-card {
          border: 1px solid #ddd !important;
          background: #fff !important;
          break-inside: avoid;
        }
        .print-table th, .print-table td {
          border: 1px solid #ccc !important;
          color: #111 !important;
          background: #fff !important;
          font-size: 9pt !important;
        }
        .print-table tr:nth-child(even) td {
          background: #f7f7f7 !important;
        }
        .grade-badge {
          border: 1px solid #999 !important;
          background: #eee !important;
          color: #333 !important;
          font-size: 8pt !important;
          padding: 1px 6px !important;
          border-radius: 4px !important;
        }
        .bar-fill { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .quad-cell { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        @page { size: A4; margin: 15mm; }
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // ── Filter options
  const companyOptions = useMemo(
    () => uniqueValues(allScans ?? [], "companyName"),
    [allScans],
  );
  const lotOptions = useMemo(
    () => uniqueValues(allScans ?? [], "lotNo"),
    [allScans],
  );
  const prOptions = useMemo(
    () => uniqueValues(allScans ?? [], "prNo"),
    [allScans],
  );

  // ── Filtered scans
  const filteredScans = useMemo(() => {
    if (!allScans) return [];
    return allScans.filter((s) => {
      if (
        isAdmin &&
        filterUserId !== "all" &&
        s.userId.toString() !== filterUserId
      )
        return false;
      if (filterCompany !== "all" && s.companyName !== filterCompany)
        return false;
      if (filterLot !== "all" && s.lotNo !== filterLot) return false;
      if (filterPR !== "all" && s.prNo !== filterPR) return false;
      return true;
    });
  }, [allScans, isAdmin, filterUserId, filterCompany, filterLot, filterPR]);

  // ── Statistics
  const stats = useMemo(() => calcStats(filteredScans), [filteredScans]);

  // ── Grade distribution
  const gradeDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of GRADES) counts[g] = 0;
    for (const s of filteredScans) counts[s.grade] = (counts[s.grade] ?? 0) + 1;
    return counts;
  }, [filteredScans]);

  const today = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());

  // ── Loading skeleton
  if (isLoading) {
    return (
      <div
        className="flex flex-col gap-4 pb-6"
        data-ocid="report.loading_state"
      >
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  // ── Error state
  if (isError) {
    return (
      <div
        className="rounded-xl border border-border bg-card p-10 text-center"
        data-ocid="report.error_state"
      >
        <AlertTriangle className="w-8 h-8 text-destructive mx-auto mb-3" />
        <p className="font-display font-bold text-foreground mb-1">
          Failed to load report data
        </p>
        <p className="text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-10 print-area">
      {/* ── Filter Controls (screen only) ───────────────────────────────── */}
      <div className="no-print">
        {/* Section header */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-base font-bold text-foreground flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              HVI 1000 Report
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {filteredScans.length} sample
              {filteredScans.length !== 1 ? "s" : ""}
              {allScans && filteredScans.length !== allScans.length
                ? ` of ${allScans.length} total`
                : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs border-border hover:border-primary/50"
              data-ocid="report.print.button"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCSV(filteredScans);
              }}
              disabled={filteredScans.length === 0}
              className="gap-1.5 text-xs border-border hover:border-primary/50"
              data-ocid="report.export.button"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filter dropdowns */}
        <div className="rounded-xl border border-border bg-card p-3 flex flex-col gap-2 mb-1">
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono mb-1">
            Filter Report
          </p>

          {/* Admin: user filter */}
          {isAdmin && users && users.length > 1 && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                User
              </span>
              <Select value={filterUserId} onValueChange={setFilterUserId}>
                <SelectTrigger
                  className="h-8 text-xs border-border bg-secondary/30"
                  data-ocid="report.user.select"
                >
                  <SelectValue placeholder="All Users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id.toString()} value={u.id.toString()}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                Company
              </span>
              <Select value={filterCompany} onValueChange={setFilterCompany}>
                <SelectTrigger
                  className="h-8 text-xs border-border bg-secondary/30"
                  data-ocid="report.company.select"
                >
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {companyOptions.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                Lot No.
              </span>
              <Select value={filterLot} onValueChange={setFilterLot}>
                <SelectTrigger
                  className="h-8 text-xs border-border bg-secondary/30"
                  data-ocid="report.lot.select"
                >
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {lotOptions.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                PR No.
              </span>
              <Select value={filterPR} onValueChange={setFilterPR}>
                <SelectTrigger
                  className="h-8 text-xs border-border bg-secondary/30"
                  data-ocid="report.pr.select"
                >
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {prOptions.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {/* ── Empty state ──────────────────────────────────────────────────── */}
      {filteredScans.length === 0 && (
        <div
          className="rounded-xl border border-border bg-card p-10 text-center"
          data-ocid="report.empty_state"
        >
          <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="font-display font-bold text-foreground mb-1">
            No samples match the filters
          </p>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            {!allScans || allScans.length === 0
              ? "Scan cotton samples first, then generate a report here."
              : "Adjust the filters above to see available data."}
          </p>
        </div>
      )}

      {filteredScans.length > 0 && (
        <>
          {/* ── Report Header ──────────────────────────────────────────── */}
          <div className="rounded-xl border border-border bg-card p-5 print-card">
            {/* HVI 1000 Certification Banner */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-[0.2em] mb-1">
                  Uster HVI 1000 Color Test
                </div>
                <h1 className="font-display font-black text-xl text-foreground leading-tight tracking-tight">
                  HVI 1000 Color Test Report
                </h1>
                <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                  Nickerson-Hunter Color Grade Analysis
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
                <span className="font-display font-black text-primary text-xs leading-none">
                  Rd
                </span>
              </div>
            </div>

            <div className="h-px bg-border mb-4" />

            {/* Meta grid */}
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="flex justify-between border-b border-border/40 pb-1">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  Company
                </span>
                <span className="font-medium text-foreground">
                  {filterCompany !== "all" ? filterCompany : "All Companies"}
                </span>
              </div>
              <div className="flex justify-between border-b border-border/40 pb-1">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  Report Date
                </span>
                <span className="font-medium text-foreground">{today}</span>
              </div>
              <div className="flex justify-between border-b border-border/40 pb-1">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  Lot No.
                </span>
                <span className="font-medium text-foreground">
                  {filterLot !== "all" ? filterLot : "All Lots"}
                </span>
              </div>
              <div className="flex justify-between border-b border-border/40 pb-1">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  Samples
                </span>
                <span className="font-medium text-foreground">
                  {filteredScans.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  PR No.
                </span>
                <span className="font-medium text-foreground">
                  {filterPR !== "all" ? filterPR : "All PRs"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">
                  Method
                </span>
                <span className="font-medium text-foreground text-[10px]">
                  USDA / HVI 1000
                </span>
              </div>
            </div>
          </div>

          {/* ── Summary Statistics ─────────────────────────────────────── */}
          {stats && (
            <div
              className="rounded-xl border border-border bg-card p-5 print-card"
              data-ocid="report.stats.card"
            >
              <h3 className="font-display font-bold text-sm text-foreground mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
                Summary Statistics
              </h3>
              <table className="w-full text-xs print-table">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-1.5 pr-4 text-muted-foreground font-mono uppercase tracking-wide text-[10px] font-medium">
                      Measurement
                    </th>
                    <th className="text-right py-1.5 text-muted-foreground font-mono uppercase tracking-wide text-[10px] font-medium">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Total Samples", stats.count.toString()],
                    ["Rd Minimum", `${stats.rdMin.toFixed(2)}%`],
                    ["Rd Maximum", `${stats.rdMax.toFixed(2)}%`],
                    ["Rd Average", `${stats.rdAvg.toFixed(2)}%`],
                    ["+b Minimum", stats.bMin.toFixed(2)],
                    ["+b Maximum", stats.bMax.toFixed(2)],
                    ["+b Average", stats.bAvg.toFixed(2)],
                  ].map(([label, value], idx) => (
                    <tr
                      key={label}
                      className={`border-b border-border/30 ${idx % 2 === 0 ? "bg-secondary/10" : ""}`}
                    >
                      <td className="py-1.5 pr-4 text-muted-foreground font-mono">
                        {label}
                      </td>
                      <td className="py-1.5 text-right font-mono-data font-bold text-foreground">
                        {value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Grade Distribution ─────────────────────────────────────── */}
          <div
            className="rounded-xl border border-border bg-card p-5 print-card"
            data-ocid="report.grade_dist.panel"
          >
            <h3 className="font-display font-bold text-sm text-foreground mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
              Grade Distribution
            </h3>
            <div className="flex flex-col gap-2.5">
              {GRADES.map((grade) => {
                const count = gradeDistribution[grade] ?? 0;
                const pct =
                  filteredScans.length > 0
                    ? Math.round((count / filteredScans.length) * 100)
                    : 0;
                const color = GRADE_BAR_COLORS[grade];
                const shortGrade = grade
                  .replace("Good Middling", "GM")
                  .replace("Strict Middling", "SM")
                  .replace("Middling (M)", "M")
                  .replace("Strict Low Middling", "SLM")
                  .replace("Low Middling", "LM")
                  .replace("Strict Good Ordinary", "SGO");

                return (
                  <div key={grade} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground w-10 shrink-0 text-right">
                      {shortGrade}
                    </span>
                    <div className="flex-1 h-5 bg-secondary/30 rounded-sm overflow-hidden relative">
                      <div
                        className="h-full rounded-sm bar-fill transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: color,
                          opacity: count === 0 ? 0.15 : 1,
                          minWidth: count > 0 ? "4px" : "0",
                        }}
                      />
                      {count > 0 && (
                        <span
                          className="absolute right-1.5 top-0 bottom-0 flex items-center text-[9px] font-mono-data font-bold leading-none"
                          style={{ color: "oklch(0.94 0.01 240)" }}
                        >
                          {count}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono-data text-muted-foreground w-8 shrink-0">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── HVI Nickerson-Hunter Color Quad ────────────────────────── */}
          <div
            className="rounded-xl border border-border bg-card p-5 print-card overflow-x-auto"
            data-ocid="report.color_quad.panel"
          >
            <h3 className="font-display font-bold text-sm text-foreground mb-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
              HVI Nickerson-Hunter Color Quad
            </h3>
            <p className="text-[10px] text-muted-foreground font-mono mb-4">
              Y-axis: Rd (Reflectance) · X-axis: +b (Yellowness)
            </p>

            <div className="relative">
              {/* Y-axis label */}
              <div
                className="absolute -left-1 top-1/2 -translate-x-full -translate-y-1/2 text-[9px] text-muted-foreground font-mono uppercase tracking-wider"
                style={{
                  writingMode: "vertical-rl",
                  transform: "rotate(180deg) translateX(50%) translateY(50%)",
                }}
              >
                Rd %
              </div>

              <div className="ml-7">
                {/* X-axis header */}
                <div
                  className="grid mb-0.5"
                  style={{
                    gridTemplateColumns: `32px repeat(${B_COLS.length}, 1fr)`,
                  }}
                >
                  <div />
                  {B_COLS.map((b) => (
                    <div
                      key={b}
                      className="text-center text-[8px] font-mono-data text-muted-foreground"
                    >
                      {b}
                    </div>
                  ))}
                </div>

                {/* Grid rows */}
                {RD_ROWS.map((rd) => (
                  <div
                    key={rd}
                    className="grid"
                    style={{
                      gridTemplateColumns: `32px repeat(${B_COLS.length}, 1fr)`,
                    }}
                  >
                    {/* Row label */}
                    <div className="text-[8px] font-mono-data text-muted-foreground flex items-center justify-end pr-1.5">
                      {rd}
                    </div>
                    {/* Cells */}
                    {B_COLS.map((bVal) => {
                      const grade = getCottonGrade(rd, bVal);
                      const bgColor = GRADE_BAR_COLORS[grade];

                      // Count samples that map to this cell
                      const dotsInCell = filteredScans.filter((s) => {
                        const cellRdLow = rd - 5;
                        const cellRdHigh = rd;
                        const cellBLow = bVal - 0.5;
                        const cellBHigh = bVal + 0.5;
                        return (
                          s.rdValue >= cellRdLow &&
                          s.rdValue < cellRdHigh &&
                          s.plusBValue >= cellBLow &&
                          s.plusBValue < cellBHigh
                        );
                      });

                      return (
                        <div
                          key={bVal}
                          className="quad-cell relative border border-background/20"
                          style={{
                            backgroundColor: bgColor,
                            opacity: 0.55,
                            height: "22px",
                          }}
                          title={`Rd≥${rd}, +b=${bVal}: ${grade}`}
                        >
                          {dotsInCell.length > 0 && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div
                                className="rounded-full bg-white border border-black/30"
                                style={{
                                  width: "8px",
                                  height: "8px",
                                  opacity: 1,
                                  boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
                                }}
                              />
                              {dotsInCell.length > 1 && (
                                <span
                                  className="absolute text-[6px] font-mono-data font-black text-white"
                                  style={{ textShadow: "0 0 2px black" }}
                                >
                                  {dotsInCell.length}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}

                {/* X-axis label */}
                <div className="text-center text-[9px] text-muted-foreground font-mono uppercase tracking-wider mt-1.5">
                  +b (Yellowness)
                </div>
              </div>
            </div>

            {/* Legend */}
            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5">
              {GRADES.map((g) => (
                <div key={g} className="flex items-center gap-1">
                  <div
                    className="w-2.5 h-2.5 rounded-sm quad-cell"
                    style={{
                      backgroundColor: GRADE_BAR_COLORS[g],
                    }}
                  />
                  <span className="text-[9px] text-muted-foreground font-mono">
                    {g
                      .replace("Good Middling", "GM")
                      .replace("Strict Middling", "SM")
                      .replace("Middling (M)", "M")
                      .replace("Strict Low Middling", "SLM")
                      .replace("Low Middling", "LM")
                      .replace("Strict Good Ordinary", "SGO")}
                  </span>
                </div>
              ))}
              <div className="flex items-center gap-1">
                <div
                  className="w-2.5 h-2.5 rounded-full bg-white border border-border/60"
                  style={{ boxShadow: "0 0 0 1px rgba(0,0,0,0.3)" }}
                />
                <span className="text-[9px] text-muted-foreground font-mono">
                  Sample
                </span>
              </div>
            </div>
          </div>

          {/* ── Full Sample Table ──────────────────────────────────────── */}
          <div
            className="rounded-xl border border-border bg-card overflow-hidden print-card"
            data-ocid="report.table"
          >
            <div className="px-5 pt-4 pb-2">
              <h3 className="font-display font-bold text-sm text-foreground flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
                Full Sample Data
              </h3>
              <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                {filteredScans.length} record
                {filteredScans.length !== 1 ? "s" : ""}
              </p>
            </div>

            <div className="overflow-x-auto">
              <Table className="print-table">
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground w-8">
                      #
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      Date / Time
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      Company
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      Lot No.
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      PR No.
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground text-right">
                      Rd
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground text-right">
                      +b
                    </TableHead>
                    <TableHead className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      Grade
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredScans.map((scan, idx) => (
                    <TableRow
                      key={scan.id.toString()}
                      className={`border-border/40 text-xs ${idx % 2 === 0 ? "bg-secondary/10" : ""} hover:bg-secondary/25`}
                      data-ocid={`report.table.row.${idx + 1}`}
                    >
                      <TableCell className="font-mono-data text-muted-foreground text-[10px] py-2">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-[10px] text-muted-foreground whitespace-nowrap py-2">
                        {formatTimestamp(scan.timestamp)}
                      </TableCell>
                      <TableCell className="py-2 max-w-[80px] truncate text-[11px]">
                        {scan.companyName || (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2 font-mono text-[10px] text-muted-foreground">
                        {scan.lotNo || (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2 font-mono text-[10px] text-muted-foreground">
                        {scan.prNo || (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono-data font-bold py-2 text-foreground">
                        {scan.rdValue.toFixed(1)}
                      </TableCell>
                      <TableCell className="text-right font-mono-data font-bold py-2 text-foreground">
                        {scan.plusBValue.toFixed(1)}
                      </TableCell>
                      <TableCell className="py-2">
                        <Badge
                          variant="outline"
                          className={`grade-badge text-[9px] px-1.5 py-0.5 border whitespace-nowrap ${getGradeColorClass(scan.grade)}`}
                        >
                          {scan.grade
                            .replace("Good Middling (GM)", "GM")
                            .replace("Strict Middling (SM)", "SM")
                            .replace("Middling (M)", "M")
                            .replace("Strict Low Middling (SLM)", "SLM")
                            .replace("Low Middling (LM)", "LM")
                            .replace("Strict Good Ordinary (SGO)", "SGO")
                            .replace("Below Grade", "Below")}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* ── Print footer ───────────────────────────────────────────── */}
          <div className="hidden print:block text-center text-[9pt] text-gray-500 mt-4 border-t border-gray-200 pt-2">
            Cotton Rd Pro · HVI 1000 Color Test Report · {today}
          </div>
        </>
      )}
    </div>
  );
}
